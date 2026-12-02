package com.example.familia_android.ui.renderer

import android.content.Context
import android.graphics.PixelFormat
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.GLUtils
import android.opengl.Matrix
import android.util.Log
import android.view.MotionEvent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.nio.IntBuffer
import java.nio.ShortBuffer
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.PI
import kotlin.math.sin

@Composable
fun NativeVrmSceneView(
    modelId: String,
    mouthOpenWeight: Float,
    onModelLoaded: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val renderer = remember { VrmGlRenderer() }
    val glSurfaceView = remember {
        InteractiveGlSurfaceView(context, renderer)
    }

    LaunchedEffect(mouthOpenWeight) {
        renderer.targetMouthOpen = mouthOpenWeight
    }

    LaunchedEffect(modelId) {
        val parsedResult = withContext(Dispatchers.Default) {
            GlbVrmParser.loadModel(context, modelId)
        }
        parsedResult.onSuccess { model ->
            glSurfaceView.queueEvent {
                renderer.setModel(model)
            }
            onModelLoaded()
        }.onFailure {
            Log.e("NativeVrmSceneView", "Failed to load model $modelId: ${it.message}")
            onModelLoaded()
        }
    }

    DisposableEffect(Unit) {
        glSurfaceView.onResume()
        onDispose {
            glSurfaceView.onPause()
        }
    }

    AndroidView(
        modifier = modifier,
        factory = { glSurfaceView }
    )
}

private class InteractiveGlSurfaceView(
    context: Context,
    private val renderer: VrmGlRenderer
) : GLSurfaceView(context) {

    private var lastTouchX = 0f
    private var lastTouchY = 0f

    init {
        setEGLContextClientVersion(3)
        setEGLConfigChooser(8, 8, 8, 8, 24, 0) // 24-bit depth buffer to prevent Z-fighting on eye layers
        holder.setFormat(PixelFormat.TRANSLUCENT)
        setRenderer(renderer)
        renderMode = RENDERMODE_CONTINUOUSLY
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val w = width.coerceAtLeast(1).toFloat()
        val h = height.coerceAtLeast(1).toFloat()

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                lastTouchX = event.x
                lastTouchY = event.y
                renderer.setTouchLookTarget(
                    nx = (event.x / w) * 2f - 1f,
                    ny = -((event.y / h) * 2f - 1f)
                )
            }
            MotionEvent.ACTION_MOVE -> {
                val dx = event.x - lastTouchX
                lastTouchX = event.x
                lastTouchY = event.y
                renderer.userYawOffset += (dx / w) * 1.4f
                renderer.setTouchLookTarget(
                    nx = (event.x / w) * 2f - 1f,
                    ny = -((event.y / h) * 2f - 1f)
                )
            }
        }
        return true
    }
}

private class GpuPrimitive(
    val vao: Int,
    val indexBuffer: Int,
    val indexCount: Int,
    val materialIndex: Int,
    val meshIndex: Int
)

class VrmGlRenderer : GLSurfaceView.Renderer {

    companion object {
        private const val TAG = "VrmGlRenderer"
        private const val MAX_JOINTS = 256

        private const val VERTEX_SHADER = """#version 300 es
            precision highp float;
            precision highp int;
            precision highp sampler2D;

            layout(location = 0) in vec3 a_Position;
            layout(location = 1) in vec3 a_Normal;
            layout(location = 2) in vec2 a_TexCoord;
            layout(location = 3) in ivec4 a_Joints;
            layout(location = 4) in vec4 a_Weights;
            layout(location = 5) in vec3 a_MorphBlink;
            layout(location = 6) in vec3 a_MorphMouth;

            uniform mat4 u_VPMatrix;
            uniform mat4 u_ModelMatrix;
            uniform int u_HasSkin;
            uniform sampler2D u_JointTex;
            uniform float u_BlinkWeight;
            uniform float u_MouthWeight;

            out vec3 v_Normal;
            out vec2 v_TexCoord;
            out vec3 v_WorldPos;

            mat4 getJointMatrix(int jointIdx) {
                int j = clamp(jointIdx, 0, 255);
                return mat4(
                    texelFetch(u_JointTex, ivec2(0, j), 0),
                    texelFetch(u_JointTex, ivec2(1, j), 0),
                    texelFetch(u_JointTex, ivec2(2, j), 0),
                    texelFetch(u_JointTex, ivec2(3, j), 0)
                );
            }

            void main() {
                vec3 morphedPos = a_Position + a_MorphBlink * u_BlinkWeight + a_MorphMouth * u_MouthWeight;
                vec4 localPos = vec4(morphedPos, 1.0);
                vec3 localNorm = a_Normal;

                mat4 worldTransform = u_ModelMatrix;
                if (u_HasSkin == 1) {
                    float wSum = a_Weights.x + a_Weights.y + a_Weights.z + a_Weights.w;
                    if (wSum > 0.001) {
                        mat4 skinMat =
                            a_Weights.x * getJointMatrix(a_Joints.x) +
                            a_Weights.y * getJointMatrix(a_Joints.y) +
                            a_Weights.z * getJointMatrix(a_Joints.z) +
                            a_Weights.w * getJointMatrix(a_Joints.w);
                        worldTransform = u_ModelMatrix * skinMat;
                    }
                }

                vec4 worldPos = worldTransform * localPos;
                v_WorldPos = worldPos.xyz;
                v_Normal = normalize(mat3(worldTransform) * localNorm);
                v_TexCoord = a_TexCoord;
                gl_Position = u_VPMatrix * worldPos;
            }
        """

        private const val FRAGMENT_SHADER = """#version 300 es
            precision mediump float;

            in vec3 v_Normal;
            in vec2 v_TexCoord;
            in vec3 v_WorldPos;

            uniform sampler2D u_BaseColorTex;
            uniform int u_HasTexture;
            uniform vec4 u_BaseColorFactor;
            uniform int u_AlphaMode; // 0: OPAQUE, 1: MASK, 2: BLEND
            uniform float u_AlphaCutoff;

            out vec4 fragColor;

            void main() {
                vec4 baseColor = u_BaseColorFactor;
                if (u_HasTexture == 1) {
                    vec4 texColor = texture(u_BaseColorTex, v_TexCoord);
                    baseColor *= texColor;
                }

                // Discard transparent cutout pixels across all alpha modes
                if (baseColor.a < 0.02) {
                    discard;
                }

                if (u_AlphaMode == 1 && baseColor.a < u_AlphaCutoff) {
                    discard;
                }

                // Soft Anime MToon Cel-Shading + Subtle Rim Light
                vec3 N = normalize(v_Normal);
                vec3 L = normalize(vec3(0.45, 0.75, -0.85));
                float ndotl = dot(N, L);
                float toonRamp = smoothstep(-0.15, 0.15, ndotl);
                vec3 shadeColor = baseColor.rgb * vec3(0.86, 0.82, 0.88);
                vec3 litColor = mix(shadeColor, baseColor.rgb, toonRamp * 0.45 + 0.55);

                // Subtle rim light
                vec3 V = normalize(vec3(0.0, 1.25, -1.3) - v_WorldPos);
                float rim = pow(1.0 - max(dot(N, V), 0.0), 3.2);
                litColor += vec3(0.06, 0.05, 0.07) * rim;

                float outAlpha = (u_AlphaMode == 0) ? 1.0 : baseColor.a;
                fragColor = vec4(litColor, outAlpha);
            }
        """
    }

    private var shaderProgram = 0
    private var uVPMatrixLoc = -1
    private var uModelMatrixLoc = -1
    private var uHasSkinLoc = -1
    private var uJointTexLoc = -1
    private var uBlinkWeightLoc = -1
    private var uMouthWeightLoc = -1
    private var uBaseColorTexLoc = -1
    private var uHasTextureLoc = -1
    private var uBaseColorFactorLoc = -1
    private var uAlphaModeLoc = -1
    private var uAlphaCutoffLoc = -1

    private var jointTextureId = 0
    private val jointFloatBuffer: FloatBuffer = ByteBuffer
        .allocateDirect(MAX_JOINTS * 16 * 4)
        .order(ByteOrder.nativeOrder())
        .asFloatBuffer()
    private val jointTempArray = FloatArray(MAX_JOINTS * 16)

    private var currentModel: ParsedVrmModel? = null
    private val gpuPrimitives = mutableListOf<GpuPrimitive>()
    private val gpuTextureIds = mutableListOf<Int>()
    private val meshToNodeMap = mutableMapOf<Int, VrmNode>()

    private val projMatrix = FloatArray(16)
    private val viewMatrix = FloatArray(16)
    private val vpMatrix = FloatArray(16)
    private val rootRotationMatrix = FloatArray(16)
    private val tempMatrix = FloatArray(16)
    private val tempQuat = FloatArray(4)

    @Volatile
    var targetMouthOpen: Float = 0f
    private var currentMouthOpen: Float = 0f

    @Volatile
    var userYawOffset: Float = 0f

    private var targetLookYaw: Float = 0f
    private var targetLookPitch: Float = 0f
    private var currentLookYaw: Float = 0f
    private var currentLookPitch: Float = 0f
    private var lookTimer: Float = 0f
    private var touchActiveTimer: Float = 0f

    private var startTimeNs = System.nanoTime()
    private var lastFrameNs = System.nanoTime()

    fun setTouchLookTarget(nx: Float, ny: Float) {
        targetLookYaw = (-nx * 0.28f).coerceIn(-0.35f, 0.35f)
        targetLookPitch = (ny * 0.18f).coerceIn(-0.22f, 0.22f)
        touchActiveTimer = 3.5f
    }

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        GLES30.glClearColor(0.97f, 0.97f, 0.99f, 1.0f)
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)
        GLES30.glDepthFunc(GLES30.GL_LEQUAL)

        shaderProgram = buildShaderProgram(VERTEX_SHADER, FRAGMENT_SHADER)
        uVPMatrixLoc = GLES30.glGetUniformLocation(shaderProgram, "u_VPMatrix")
        uModelMatrixLoc = GLES30.glGetUniformLocation(shaderProgram, "u_ModelMatrix")
        uHasSkinLoc = GLES30.glGetUniformLocation(shaderProgram, "u_HasSkin")
        uJointTexLoc = GLES30.glGetUniformLocation(shaderProgram, "u_JointTex")
        uBlinkWeightLoc = GLES30.glGetUniformLocation(shaderProgram, "u_BlinkWeight")
        uMouthWeightLoc = GLES30.glGetUniformLocation(shaderProgram, "u_MouthWeight")
        uBaseColorTexLoc = GLES30.glGetUniformLocation(shaderProgram, "u_BaseColorTex")
        uHasTextureLoc = GLES30.glGetUniformLocation(shaderProgram, "u_HasTexture")
        uBaseColorFactorLoc = GLES30.glGetUniformLocation(shaderProgram, "u_BaseColorFactor")
        uAlphaModeLoc = GLES30.glGetUniformLocation(shaderProgram, "u_AlphaMode")
        uAlphaCutoffLoc = GLES30.glGetUniformLocation(shaderProgram, "u_AlphaCutoff")

        // Create 4x256 RGBA32F texture for GPU skeletal skinning
        val texArr = IntArray(1)
        GLES30.glGenTextures(1, texArr, 0)
        jointTextureId = texArr[0]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, jointTextureId)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)

        for (j in 0 until MAX_JOINTS) {
            Matrix.setIdentityM(jointTempArray, j * 16)
        }
        jointFloatBuffer.position(0)
        jointFloatBuffer.put(jointTempArray)
        jointFloatBuffer.position(0)
        GLES30.glTexImage2D(
            GLES30.GL_TEXTURE_2D,
            0,
            GLES30.GL_RGBA32F,
            4,
            MAX_JOINTS,
            0,
            GLES30.GL_RGBA,
            GLES30.GL_FLOAT,
            jointFloatBuffer
        )
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        GLES30.glViewport(0, 0, width, height)
        val aspect = width.toFloat() / height.coerceAtLeast(1).toFloat()
        val fovY = if (aspect < 1.0f) (28.0f / aspect).coerceAtMost(52.0f) else 28.0f
        Matrix.perspectiveM(projMatrix, 0, fovY, aspect, 0.1f, 20.0f)

        // Camera positioned in front of character upper-body with clear headroom below the TopBar
        Matrix.setLookAtM(
            viewMatrix, 0,
            0f, 1.39f, -1.34f, // Eye position
            0f, 1.22f, 0f,     // Look-at target
            0f, 1f, 0f         // Up vector
        )
        Matrix.multiplyMM(vpMatrix, 0, projMatrix, 0, viewMatrix, 0)
    }

    fun setModel(model: ParsedVrmModel) {
        cleanupGpuResources()
        currentModel = model
        meshToNodeMap.clear()

        for (node in model.nodes) {
            if (node.meshIndex >= 0) {
                meshToNodeMap[node.meshIndex] = node
            }
        }

        // Upload textures
        for (bmp in model.textures) {
            if (bmp != null && !bmp.isRecycled) {
                val tArr = IntArray(1)
                GLES30.glGenTextures(1, tArr, 0)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tArr[0])
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_REPEAT)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_REPEAT)
                GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, bmp, 0)
                GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
                gpuTextureIds.add(tArr[0])
            } else {
                gpuTextureIds.add(0)
            }
        }

        // Upload primitives into VAOs
        for (prim in model.primitives) {
            val vaoArr = IntArray(1)
            GLES30.glGenVertexArrays(1, vaoArr, 0)
            val vao = vaoArr[0]
            GLES30.glBindVertexArray(vao)

            val vbos = IntArray(8)
            GLES30.glGenBuffers(8, vbos, 0)

            // 0: Position
            uploadFloatBuffer(vbos[0], 0, 3, prim.positions)
            // 1: Normal
            uploadFloatBuffer(vbos[1], 1, 3, prim.normals)
            // 2: UV
            uploadFloatBuffer(vbos[2], 2, 2, prim.uvs)
            // 3: Joints (Short -> Integer attribute)
            uploadJointBuffer(vbos[3], 3, prim.joints)
            // 4: Weights
            uploadFloatBuffer(vbos[4], 4, 4, prim.weights)
            // 5: Morph Blink
            val blinkDeltas = prim.morphBlinkDeltas ?: FloatArray(prim.vertexCount * 3)
            uploadFloatBuffer(vbos[5], 5, 3, blinkDeltas)
            // 6: Morph Mouth ('aa')
            val mouthDeltas = prim.morphMouthDeltas ?: FloatArray(prim.vertexCount * 3)
            uploadFloatBuffer(vbos[6], 6, 3, mouthDeltas)

            // 7: Element Index Buffer
            val ibuf: IntBuffer = ByteBuffer
                .allocateDirect(prim.indices.size * 4)
                .order(ByteOrder.nativeOrder())
                .asIntBuffer()
                .put(prim.indices)
            ibuf.position(0)
            GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, vbos[7])
            GLES30.glBufferData(
                GLES30.GL_ELEMENT_ARRAY_BUFFER,
                prim.indices.size * 4,
                ibuf,
                GLES30.GL_STATIC_DRAW
            )

            GLES30.glBindVertexArray(0)

            gpuPrimitives.add(
                GpuPrimitive(
                    vao = vao,
                    indexBuffer = vbos[7],
                    indexCount = prim.indices.size,
                    materialIndex = prim.materialIndex,
                    meshIndex = prim.meshIndex
                )
            )
        }
    }

    override fun onDrawFrame(gl: GL10?) {
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT)

        val model = currentModel ?: return
        if (shaderProgram == 0 || gpuPrimitives.isEmpty()) return

        val nowNs = System.nanoTime()
        val dt = ((nowNs - lastFrameNs) / 1_000_000_000.0f).coerceIn(0.001f, 0.1f)
        lastFrameNs = nowNs
        val elapsedSec = ((nowNs - startTimeNs) / 1_000_000_000.0f)

        // 1. Update procedural bones (standing pose, breathing, head look-at)
        updateProceduralAnimation(model, elapsedSec, dt)

        // 2. Compute Blink & Lip-Sync weights
        val blinkPhase = elapsedSec % 4.2f
        val blinkWeight = if (blinkPhase < 0.15f) {
            sin((blinkPhase / 0.15f) * PI.toFloat()).coerceIn(0f, 1f)
        } else 0f

        currentMouthOpen += (targetMouthOpen - currentMouthOpen) * (18f * dt).coerceIn(0f, 1f)

        // 3. Render all primitives
        GLES30.glUseProgram(shaderProgram)
        GLES30.glUniformMatrix4fv(uVPMatrixLoc, 1, false, vpMatrix, 0)
        GLES30.glUniform1f(uBlinkWeightLoc, blinkWeight)
        GLES30.glUniform1f(uMouthWeightLoc, currentMouthOpen)

        var lastBoundSkinIdx = -2

        for (prim in gpuPrimitives) {
            val mat = model.materials.getOrElse(prim.materialIndex) { model.materials.first() }
            val meshNode = meshToNodeMap[prim.meshIndex]
            val skinIdx = meshNode?.skinIndex ?: -1

            if (skinIdx >= 0 && skinIdx in model.skins.indices) {
                GLES30.glUniform1i(uHasSkinLoc, 1)
                Matrix.setIdentityM(tempMatrix, 0)
                GLES30.glUniformMatrix4fv(uModelMatrixLoc, 1, false, tempMatrix, 0)

                if (skinIdx != lastBoundSkinIdx) {
                    uploadSkinJointMatrices(model, model.skins[skinIdx])
                    lastBoundSkinIdx = skinIdx
                }
                GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, jointTextureId)
                GLES30.glUniform1i(uJointTexLoc, 1)
            } else {
                GLES30.glUniform1i(uHasSkinLoc, 0)
                val worldMat = meshNode?.worldMatrix ?: rootRotationMatrix
                GLES30.glUniformMatrix4fv(uModelMatrixLoc, 1, false, worldMat, 0)
            }

            // Material uniforms & state
            GLES30.glUniform4fv(uBaseColorFactorLoc, 1, mat.baseColor, 0)
            GLES30.glUniform1f(uAlphaCutoffLoc, mat.alphaCutoff)

            val alphaModeInt = when (mat.alphaMode) {
                "MASK" -> 1
                "BLEND" -> 2
                else -> 0
            }
            GLES30.glUniform1i(uAlphaModeLoc, alphaModeInt)

            if (alphaModeInt == 2) {
                GLES30.glEnable(GLES30.GL_BLEND)
                GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA)
                GLES30.glDepthMask(false) // Never write transparent depth so eyes behind sunglasses remain visible!
            } else {
                GLES30.glDisable(GLES30.GL_BLEND)
                GLES30.glDepthMask(true)
            }

            if (mat.isEyeOverlay) {
                GLES30.glEnable(GLES30.GL_POLYGON_OFFSET_FILL)
                GLES30.glPolygonOffset(-2.0f, -2.0f) // Pull iris and highlights slightly forward so EyeWhite never covers them
            } else {
                GLES30.glDisable(GLES30.GL_POLYGON_OFFSET_FILL)
            }

            if (mat.doubleSided) {
                GLES30.glDisable(GLES30.GL_CULL_FACE)
            } else {
                GLES30.glEnable(GLES30.GL_CULL_FACE)
                GLES30.glCullFace(GLES30.GL_BACK)
            }

            val glTexId = gpuTextureIds.getOrNull(mat.textureIndex) ?: 0
            if (glTexId != 0) {
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, glTexId)
                GLES30.glUniform1i(uBaseColorTexLoc, 0)
                GLES30.glUniform1i(uHasTextureLoc, 1)
            } else {
                GLES30.glUniform1i(uHasTextureLoc, 0)
            }

            GLES30.glBindVertexArray(prim.vao)
            GLES30.glDrawElements(GLES30.GL_TRIANGLES, prim.indexCount, GLES30.GL_UNSIGNED_INT, 0)
        }

        GLES30.glBindVertexArray(0)
        GLES30.glDisable(GLES30.GL_BLEND)
        GLES30.glDisable(GLES30.GL_POLYGON_OFFSET_FILL)
        GLES30.glDepthMask(true)
    }

    private fun updateProceduralAnimation(model: ParsedVrmModel, time: Float, dt: Float) {
        // Update random idle gaze if user isn't actively touching
        if (touchActiveTimer > 0f) {
            touchActiveTimer -= dt
        } else {
            lookTimer -= dt
            if (lookTimer <= 0f) {
                lookTimer = 2.5f + (Math.random().toFloat() * 3.0f)
                val mode = (Math.random() * 3).toInt()
                if (mode == 0) {
                    targetLookYaw = 0f
                    targetLookPitch = 0f
                } else {
                    targetLookYaw = ((Math.random().toFloat() - 0.5f) * 0.25f)
                    targetLookPitch = ((Math.random().toFloat() - 0.5f) * 0.12f)
                }
            }
        }

        currentLookYaw += (targetLookYaw - currentLookYaw) * (4f * dt).coerceIn(0f, 1f)
        currentLookPitch += (targetLookPitch - currentLookPitch) * (4f * dt).coerceIn(0f, 1f)

        // Reset all bone anim rotations to identity quaternion
        for (node in model.nodes) {
            node.animRotation[0] = 0f
            node.animRotation[1] = 0f
            node.animRotation[2] = 0f
            node.animRotation[3] = 1f
        }

        // Apply VRM humanoid bone rotations (matching original index.html pose & breathing!)
        val sign = if (model.isVrm1) -1f else 1f

        model.humanoidBones["chest"]?.let { idx ->
            model.nodes.getOrNull(idx)?.let { node ->
                GlbVrmParser.eulerToQuaternion(sin(time * 2.0f) * 0.02f, 0f, 0f, node.animRotation)
            }
        }

        model.humanoidBones["spine"]?.let { idx ->
            model.nodes.getOrNull(idx)?.let { node ->
                GlbVrmParser.eulerToQuaternion(
                    sin(time * 1.5f) * 0.01f,
                    sin(time * 0.8f) * 0.01f,
                    0f,
                    node.animRotation
                )
            }
        }

        model.humanoidBones["neck"]?.let { idx ->
            model.nodes.getOrNull(idx)?.let { node ->
                GlbVrmParser.eulerToQuaternion(
                    currentLookPitch * 0.4f,
                    currentLookYaw * 0.4f,
                    0f,
                    node.animRotation
                )
            }
        }

        model.humanoidBones["head"]?.let { idx ->
            model.nodes.getOrNull(idx)?.let { node ->
                GlbVrmParser.eulerToQuaternion(
                    currentLookPitch * 0.6f,
                    currentLookYaw * 0.6f,
                    sin(time * 0.9f) * 0.015f,
                    node.animRotation
                )
            }
        }

        // Relaxed standing arms: elbows angled slightly backward, forearms softly bent forward
        model.humanoidBones["leftUpperArm"]?.let { idx ->
            model.nodes.getOrNull(idx)?.let { node ->
                GlbVrmParser.eulerToQuaternion(
                    0.02f * sign,
                    -0.38f * sign,
                    (1.24f + sin(time * 1.5f) * 0.015f) * sign,
                    node.animRotation
                )
            }
        }

        model.humanoidBones["rightUpperArm"]?.let { idx ->
            model.nodes.getOrNull(idx)?.let { node ->
                GlbVrmParser.eulerToQuaternion(
                    0.02f * sign,
                    0.38f * sign,
                    (-1.24f - sin(time * 1.5f) * 0.015f) * sign,
                    node.animRotation
                )
            }
        }

        model.humanoidBones["leftLowerArm"]?.let { idx ->
            model.nodes.getOrNull(idx)?.let { node ->
                GlbVrmParser.eulerToQuaternion(
                    0f,
                    0.48f * sign,
                    0.14f * sign,
                    node.animRotation
                )
            }
        }

        model.humanoidBones["rightLowerArm"]?.let { idx ->
            model.nodes.getOrNull(idx)?.let { node ->
                GlbVrmParser.eulerToQuaternion(
                    0f,
                    -0.48f * sign,
                    -0.14f * sign,
                    node.animRotation
                )
            }
        }

        model.humanoidBones["leftHand"]?.let { idx ->
            model.nodes.getOrNull(idx)?.let { node ->
                GlbVrmParser.eulerToQuaternion(-0.08f * sign, 0.06f * sign, 0.08f * sign, node.animRotation)
            }
        }

        model.humanoidBones["rightHand"]?.let { idx ->
            model.nodes.getOrNull(idx)?.let { node ->
                GlbVrmParser.eulerToQuaternion(-0.08f * sign, -0.06f * sign, -0.08f * sign, node.animRotation)
            }
        }

        applyRelaxedFingerPose(model, sign)

        // Compute Local & World Matrices down the Scene Graph
        Matrix.setIdentityM(rootRotationMatrix, 0)
        val baseYawDeg = if (model.isVrm1) 180f else 0f
        val totalYawDeg = baseYawDeg + Math.toDegrees(userYawOffset.toDouble()).toFloat()
        Matrix.rotateM(rootRotationMatrix, 0, totalYawDeg, 0f, 1f, 0f)

        for (rootIdx in model.rootNodes) {
            updateNodeHierarchy(model, rootIdx, rootRotationMatrix)
        }
    }

    private fun applyRelaxedFingerPose(model: ParsedVrmModel, sign: Float) {
        val fingerCurls = listOf(
            "Index" to floatArrayOf(0.18f, 0.28f, 0.20f),
            "Middle" to floatArrayOf(0.22f, 0.34f, 0.24f),
            "Ring" to floatArrayOf(0.26f, 0.40f, 0.28f),
            "Little" to floatArrayOf(0.30f, 0.44f, 0.30f)
        )
        val segments = listOf("Proximal", "Intermediate", "Distal")
        val sides = listOf("left" to 1f, "right" to -1f)

        for ((sidePrefix, sideSign) in sides) {
            val s = sideSign * sign
            for ((finger, angles) in fingerCurls) {
                segments.forEachIndexed { idx, segment ->
                    val boneKey = "$sidePrefix$finger$segment"
                    model.humanoidBones[boneKey]?.let { boneIdx ->
                        model.nodes.getOrNull(boneIdx)?.let { node ->
                            GlbVrmParser.eulerToQuaternion(0f, 0f, angles[idx] * s, node.animRotation)
                        }
                    }
                }
            }

            // Gentle inward thumb relaxation
            val thumbSpecs = listOf(
                "ThumbMetacarpal" to (0.12f to 0.08f),
                "ThumbProximal" to (0.20f to 0.16f),
                "ThumbDistal" to (0.22f to 0.10f)
            )
            for ((boneSuffix, ryRz) in thumbSpecs) {
                model.humanoidBones["$sidePrefix$boneSuffix"]?.let { boneIdx ->
                    model.nodes.getOrNull(boneIdx)?.let { node ->
                        GlbVrmParser.eulerToQuaternion(0f, ryRz.first * s, ryRz.second * s, node.animRotation)
                    }
                }
            }
        }
    }

    private fun updateNodeHierarchy(model: ParsedVrmModel, nodeIdx: Int, parentWorldMatrix: FloatArray) {
        val node = model.nodes.getOrNull(nodeIdx) ?: return

        if (node.baseMatrix != null) {
            System.arraycopy(node.baseMatrix, 0, node.localMatrix, 0, 16)
        } else {
            GlbVrmParser.multiplyQuaternions(node.baseRotation, node.animRotation, tempQuat)
            GlbVrmParser.trsToMatrix(node.baseTranslation, tempQuat, node.baseScale, node.localMatrix)
        }

        Matrix.multiplyMM(node.worldMatrix, 0, parentWorldMatrix, 0, node.localMatrix, 0)

        for (childIdx in node.children) {
            updateNodeHierarchy(model, childIdx, node.worldMatrix)
        }
    }

    private fun uploadSkinJointMatrices(model: ParsedVrmModel, skin: VrmSkin) {
        val count = skin.joints.size.coerceAtMost(MAX_JOINTS)
        for (j in 0 until count) {
            val jointNodeIdx = skin.joints[j]
            val jointNode = model.nodes.getOrNull(jointNodeIdx)
            if (jointNode != null) {
                Matrix.multiplyMM(
                    jointTempArray, j * 16,
                    jointNode.worldMatrix, 0,
                    skin.inverseBindMatrices, j * 16
                )
            } else {
                Matrix.setIdentityM(jointTempArray, j * 16)
            }
        }

        jointFloatBuffer.position(0)
        jointFloatBuffer.put(jointTempArray, 0, count * 16)
        jointFloatBuffer.position(0)

        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, jointTextureId)
        GLES30.glTexSubImage2D(
            GLES30.GL_TEXTURE_2D,
            0,
            0,
            0,
            4,
            count,
            GLES30.GL_RGBA,
            GLES30.GL_FLOAT,
            jointFloatBuffer
        )
    }

    private fun uploadFloatBuffer(vbo: Int, attrIndex: Int, components: Int, data: FloatArray) {
        val fb: FloatBuffer = ByteBuffer
            .allocateDirect(data.size * 4)
            .order(ByteOrder.nativeOrder())
            .asFloatBuffer()
            .put(data)
        fb.position(0)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo)
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, data.size * 4, fb, GLES30.GL_STATIC_DRAW)
        GLES30.glEnableVertexAttribArray(attrIndex)
        GLES30.glVertexAttribPointer(attrIndex, components, GLES30.GL_FLOAT, false, 0, 0)
    }

    private fun uploadJointBuffer(vbo: Int, attrIndex: Int, data: ShortArray) {
        val sb: ShortBuffer = ByteBuffer
            .allocateDirect(data.size * 2)
            .order(ByteOrder.nativeOrder())
            .asShortBuffer()
            .put(data)
        sb.position(0)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo)
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, data.size * 2, sb, GLES30.GL_STATIC_DRAW)
        GLES30.glEnableVertexAttribArray(attrIndex)
        GLES30.glVertexAttribIPointer(attrIndex, 4, GLES30.GL_UNSIGNED_SHORT, 0, 0)
    }

    private fun cleanupGpuResources() {
        if (gpuPrimitives.isNotEmpty()) {
            val vaos = gpuPrimitives.map { it.vao }.toIntArray()
            GLES30.glDeleteVertexArrays(vaos.size, vaos, 0)
            gpuPrimitives.clear()
        }
        if (gpuTextureIds.isNotEmpty()) {
            val validTex = gpuTextureIds.filter { it != 0 }.toIntArray()
            if (validTex.isNotEmpty()) {
                GLES30.glDeleteTextures(validTex.size, validTex, 0)
            }
            gpuTextureIds.clear()
        }
    }

    private fun buildShaderProgram(vertexSrc: String, fragmentSrc: String): Int {
        val vs = compileShader(GLES30.GL_VERTEX_SHADER, vertexSrc)
        val fs = compileShader(GLES30.GL_FRAGMENT_SHADER, fragmentSrc)
        val prog = GLES30.glCreateProgram()
        GLES30.glAttachShader(prog, vs)
        GLES30.glAttachShader(prog, fs)
        GLES30.glLinkProgram(prog)
        val linkStatus = IntArray(1)
        GLES30.glGetProgramiv(prog, GLES30.GL_LINK_STATUS, linkStatus, 0)
        if (linkStatus[0] == 0) {
            Log.e(TAG, "Shader Program Link Error: ${GLES30.glGetProgramInfoLog(prog)}")
        }
        return prog
    }

    private fun compileShader(type: Int, src: String): Int {
        val shader = GLES30.glCreateShader(type)
        GLES30.glShaderSource(shader, src)
        GLES30.glCompileShader(shader)
        val compiled = IntArray(1)
        GLES30.glGetShaderiv(shader, GLES30.GL_COMPILE_STATUS, compiled, 0)
        if (compiled[0] == 0) {
            Log.e(TAG, "Shader Compile Error: ${GLES30.glGetShaderInfoLog(shader)}")
        }
        return shader
    }
}

