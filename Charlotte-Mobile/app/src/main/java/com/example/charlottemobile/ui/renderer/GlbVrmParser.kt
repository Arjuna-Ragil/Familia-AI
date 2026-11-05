package com.example.charlottemobile.ui.renderer

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.opengl.Matrix
import android.util.Log
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.cos
import kotlin.math.sin

class VrmNode(
    val index: Int,
    val name: String,
    val meshIndex: Int = -1,
    val skinIndex: Int = -1,
    val children: IntArray = IntArray(0),
    val baseTranslation: FloatArray = floatArrayOf(0f, 0f, 0f),
    val baseRotation: FloatArray = floatArrayOf(0f, 0f, 0f, 1f), // x, y, z, w
    val baseScale: FloatArray = floatArrayOf(1f, 1f, 1f),
    val baseMatrix: FloatArray? = null
) {
    var parentIndex: Int = -1
    // Dynamic local euler/quaternion override for procedural animation
    val animRotation: FloatArray = floatArrayOf(0f, 0f, 0f, 1f)
    val localMatrix: FloatArray = FloatArray(16)
    val worldMatrix: FloatArray = FloatArray(16)

    init {
        Matrix.setIdentityM(localMatrix, 0)
        Matrix.setIdentityM(worldMatrix, 0)
    }
}

class VrmSkin(
    val joints: IntArray,
    val inverseBindMatrices: FloatArray // 16 * joints.size
)

class VrmMaterial(
    val name: String,
    val baseColor: FloatArray = floatArrayOf(1f, 1f, 1f, 1f),
    val shadeColor: FloatArray = floatArrayOf(0.88f, 0.82f, 0.86f, 1f),
    val textureIndex: Int = -1,
    val alphaMode: String = "OPAQUE", // OPAQUE, MASK, BLEND
    val alphaCutoff: Float = 0.5f,
    val doubleSided: Boolean = false,
    val renderQueue: Int = 2000,
    val isEyeOverlay: Boolean = false
)

class VrmPrimitiveData(
    val meshIndex: Int,
    val vertexCount: Int,
    val positions: FloatArray,      // 3 * vertexCount
    val normals: FloatArray,        // 3 * vertexCount
    val uvs: FloatArray,            // 2 * vertexCount
    val joints: ShortArray,         // 4 * vertexCount
    val weights: FloatArray,        // 4 * vertexCount
    val indices: IntArray,
    val materialIndex: Int,
    val morphBlinkDeltas: FloatArray?, // 3 * vertexCount (or null)
    val morphMouthDeltas: FloatArray?  // 3 * vertexCount (or null)
)

class ParsedVrmModel(
    val nodes: List<VrmNode>,
    val rootNodes: IntArray,
    val skins: List<VrmSkin>,
    val materials: List<VrmMaterial>,
    val textures: List<Bitmap?>,
    val primitives: List<VrmPrimitiveData>,
    val humanoidBones: Map<String, Int>, // e.g. "chest" -> nodeIndex
    val isVrm1: Boolean
)

object GlbVrmParser {

    private const val TAG = "GlbVrmParser"
    private val jsonParser = Json { ignoreUnknownKeys = true }

    fun loadModel(context: Context, modelId: String): Result<ParsedVrmModel> {
        return try {
            val bytes = when {
                modelId.startsWith("asset:") -> {
                    val assetName = modelId.removePrefix("asset:")
                    context.assets.open(assetName).use(InputStream::readBytes)
                }
                modelId.startsWith("file:") -> {
                    val path = modelId.removePrefix("file:")
                    File(path).readBytes()
                }
                else -> {
                    context.assets.open(modelId).use(InputStream::readBytes)
                }
            }
            parseGlbBytes(bytes)
        } catch (e: Exception) {
            Log.e(TAG, "Error loading 3D model ($modelId): ${e.message}", e)
            Result.failure(e)
        }
    }

    private fun parseGlbBytes(bytes: ByteArray): Result<ParsedVrmModel> {
        if (bytes.size < 20) {
            return Result.failure(IllegalArgumentException("File terlalu kecil untuk GLB/VRM"))
        }

        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        val magic = buf.int
        if (magic != 0x46546C67) { // "glTF"
            return Result.failure(IllegalArgumentException("Header magic bukan glTF/VRM yang valid"))
        }
        val version = buf.int
        val totalLen = buf.int

        // Chunk 0: JSON
        val jsonChunkLen = buf.int
        val jsonChunkType = buf.int
        if (jsonChunkType != 0x4E4F534A) { // "JSON"
            return Result.failure(IllegalArgumentException("Chunk pertama bukan JSON"))
        }
        val jsonString = String(bytes, 20, jsonChunkLen, Charsets.UTF_8)

        // Chunk 1: BIN
        val binOffsetBase: Int
        val binLength: Int
        val nextChunkPos = 20 + jsonChunkLen
        if (nextChunkPos + 8 <= bytes.size) {
            buf.position(nextChunkPos)
            binLength = buf.int
            val binType = buf.int
            binOffsetBase = if (binType == 0x004E4942) nextChunkPos + 8 else 0
        } else {
            binOffsetBase = 0
            binLength = 0
        }

        val root = jsonParser.parseToJsonElement(jsonString).jsonObject

        val accessors = root["accessors"]?.jsonArray ?: JsonArray(emptyList())
        val bufferViews = root["bufferViews"]?.jsonArray ?: JsonArray(emptyList())

        // 1. Parse Nodes
        val nodesJson = root["nodes"]?.jsonArray ?: JsonArray(emptyList())
        val nodes = ArrayList<VrmNode>(nodesJson.size)
        for (i in 0 until nodesJson.size) {
            val nj = nodesJson[i].jsonObject
            val name = nj["name"]?.jsonPrimitive?.content ?: "node_$i"
            val meshIdx = nj["mesh"]?.jsonPrimitive?.intOrNull ?: -1
            val skinIdx = nj["skin"]?.jsonPrimitive?.intOrNull ?: -1
            val childrenArr = nj["children"]?.jsonArray?.let { arr ->
                IntArray(arr.size) { idx -> arr[idx].jsonPrimitive.intOrNull ?: 0 }
            } ?: IntArray(0)

            val t = nj["translation"]?.jsonArray?.let {
                floatArrayOf(
                    it[0].jsonPrimitive.floatOrNull ?: 0f,
                    it[1].jsonPrimitive.floatOrNull ?: 0f,
                    it[2].jsonPrimitive.floatOrNull ?: 0f
                )
            } ?: floatArrayOf(0f, 0f, 0f)

            val r = nj["rotation"]?.jsonArray?.let {
                floatArrayOf(
                    it[0].jsonPrimitive.floatOrNull ?: 0f,
                    it[1].jsonPrimitive.floatOrNull ?: 0f,
                    it[2].jsonPrimitive.floatOrNull ?: 0f,
                    it[3].jsonPrimitive.floatOrNull ?: 1f
                )
            } ?: floatArrayOf(0f, 0f, 0f, 1f)

            val s = nj["scale"]?.jsonArray?.let {
                floatArrayOf(
                    it[0].jsonPrimitive.floatOrNull ?: 1f,
                    it[1].jsonPrimitive.floatOrNull ?: 1f,
                    it[2].jsonPrimitive.floatOrNull ?: 1f
                )
            } ?: floatArrayOf(1f, 1f, 1f)

            val m = nj["matrix"]?.jsonArray?.let { arr ->
                FloatArray(16) { idx -> arr[idx].jsonPrimitive.floatOrNull ?: 0f }
            }

            nodes.add(VrmNode(i, name, meshIdx, skinIdx, childrenArr, t, r, s, m))
        }
        for (node in nodes) {
            for (childIdx in node.children) {
                if (childIdx in nodes.indices) {
                    nodes[childIdx].parentIndex = node.index
                }
            }
        }
        val rootNodes = nodes.filter { it.parentIndex == -1 }.map { it.index }.toIntArray()

        // 2. Parse Humanoid Bones & BlendShape / Expression mappings (VRM 0.x and VRM 1.0)
        val extensions = root["extensions"]?.jsonObject
        val vrm0Ext = extensions?.get("VRM")?.jsonObject
        val vrm1Ext = extensions?.get("VRMC_vrm")?.jsonObject
        val isVrm1 = vrm1Ext != null

        val humanoidBones = mutableMapOf<String, Int>()
        // Maps meshIndex -> morphTargetIndex for blink and mouth ('aa')
        val blinkMorphTargetByMesh = mutableMapOf<Int, Int>()
        val mouthMorphTargetByMesh = mutableMapOf<Int, Int>()

        if (vrm0Ext != null) {
            vrm0Ext["humanoid"]?.jsonObject?.get("humanBones")?.jsonArray?.forEach { elem ->
                val obj = elem.jsonObject
                val boneName = obj["bone"]?.jsonPrimitive?.content ?: return@forEach
                val nodeIdx = obj["node"]?.jsonPrimitive?.intOrNull ?: return@forEach
                humanoidBones[boneName] = nodeIdx
            }

            vrm0Ext["blendShapeMaster"]?.jsonObject?.get("blendShapeGroups")?.jsonArray?.forEach { elem ->
                val grp = elem.jsonObject
                val preset = grp["presetName"]?.jsonPrimitive?.content?.lowercase().orEmpty()
                val name = grp["name"]?.jsonPrimitive?.content?.lowercase().orEmpty()
                val binds = grp["binds"]?.jsonArray ?: return@forEach

                val isBlink = preset == "blink" || name == "blink"
                val isMouth = preset == "a" || preset == "aa" || name == "a" || name == "aa" || name == "mouth_a"

                if (isBlink || isMouth) {
                    for (bindElem in binds) {
                        val bObj = bindElem.jsonObject
                        val meshIdx = bObj["mesh"]?.jsonPrimitive?.intOrNull ?: continue
                        val targetIdx = bObj["index"]?.jsonPrimitive?.intOrNull ?: continue
                        if (isBlink) blinkMorphTargetByMesh[meshIdx] = targetIdx
                        if (isMouth) mouthMorphTargetByMesh[meshIdx] = targetIdx
                    }
                }
            }
        } else if (vrm1Ext != null) {
            vrm1Ext["humanoid"]?.jsonObject?.get("humanBones")?.jsonObject?.forEach { (boneName, elem) ->
                val nodeIdx = elem.jsonObject["node"]?.jsonPrimitive?.intOrNull ?: return@forEach
                humanoidBones[boneName] = nodeIdx
            }

            val presetObj = vrm1Ext["expressions"]?.jsonObject?.get("preset")?.jsonObject
            presetObj?.get("blink")?.jsonObject?.get("morphTargetBinds")?.jsonArray?.forEach { bindElem ->
                val bObj = bindElem.jsonObject
                val nodeIdx = bObj["node"]?.jsonPrimitive?.intOrNull ?: return@forEach
                val targetIdx = bObj["index"]?.jsonPrimitive?.intOrNull ?: return@forEach
                val meshIdx = nodes.getOrNull(nodeIdx)?.meshIndex ?: -1
                if (meshIdx >= 0) blinkMorphTargetByMesh[meshIdx] = targetIdx
            }
            presetObj?.get("aa")?.jsonObject?.get("morphTargetBinds")?.jsonArray?.forEach { bindElem ->
                val bObj = bindElem.jsonObject
                val nodeIdx = bObj["node"]?.jsonPrimitive?.intOrNull ?: return@forEach
                val targetIdx = bObj["index"]?.jsonPrimitive?.intOrNull ?: return@forEach
                val meshIdx = nodes.getOrNull(nodeIdx)?.meshIndex ?: -1
                if (meshIdx >= 0) mouthMorphTargetByMesh[meshIdx] = targetIdx
            }
        }

        // Fallback bone name heuristic for standard GLB / VRoid skeletons if extension missing
        if (humanoidBones.isEmpty()) {
            nodes.forEach { n ->
                val low = n.name.lowercase()
                when {
                    "j_bip_c_chest" in low || low == "chest" -> humanoidBones.putIfAbsent("chest", n.index)
                    "j_bip_c_spine" in low || low == "spine" -> humanoidBones.putIfAbsent("spine", n.index)
                    "j_bip_c_neck" in low || low == "neck" -> humanoidBones.putIfAbsent("neck", n.index)
                    "j_bip_c_head" in low || low == "head" -> humanoidBones.putIfAbsent("head", n.index)
                    "j_bip_l_upperarm" in low -> humanoidBones.putIfAbsent("leftUpperArm", n.index)
                    "j_bip_r_upperarm" in low -> humanoidBones.putIfAbsent("rightUpperArm", n.index)
                    "j_bip_l_lowerarm" in low -> humanoidBones.putIfAbsent("leftLowerArm", n.index)
                    "j_bip_r_lowerarm" in low -> humanoidBones.putIfAbsent("rightLowerArm", n.index)
                    "j_bip_l_hand" in low -> humanoidBones.putIfAbsent("leftHand", n.index)
                    "j_bip_r_hand" in low -> humanoidBones.putIfAbsent("rightHand", n.index)
                }
            }
        }

        // 3. Parse Skins
        val skinsJson = root["skins"]?.jsonArray ?: JsonArray(emptyList())
        val skins = ArrayList<VrmSkin>(skinsJson.size)
        for (i in 0 until skinsJson.size) {
            val sj = skinsJson[i].jsonObject
            val jointsArr = sj["joints"]?.jsonArray?.let { arr ->
                IntArray(arr.size) { idx -> arr[idx].jsonPrimitive.intOrNull ?: 0 }
            } ?: IntArray(0)

            val ibmAccessor = sj["inverseBindMatrices"]?.jsonPrimitive?.intOrNull ?: -1
            val ibmFloats = if (ibmAccessor >= 0) {
                readFloatAccessor(bytes, binOffsetBase, accessors, bufferViews, ibmAccessor, 16)
            } else {
                FloatArray(jointsArr.size * 16).apply {
                    for (j in jointsArr.indices) Matrix.setIdentityM(this, j * 16)
                }
            }
            skins.add(VrmSkin(jointsArr, ibmFloats))
        }

        // 4. Parse Images & Textures
        val imagesJson = root["images"]?.jsonArray ?: JsonArray(emptyList())
        val texturesJson = root["textures"]?.jsonArray ?: JsonArray(emptyList())
        val decodedImages = ArrayList<Bitmap?>(imagesJson.size)
        for (i in 0 until imagesJson.size) {
            val imgObj = imagesJson[i].jsonObject
            val bvIdx = imgObj["bufferView"]?.jsonPrimitive?.intOrNull ?: -1
            val bmp = if (bvIdx in 0 until bufferViews.size && binOffsetBase > 0) {
                val bv = bufferViews[bvIdx].jsonObject
                val offset = bv["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0
                val length = bv["byteLength"]?.jsonPrimitive?.intOrNull ?: 0
                runCatching {
                    val opts = BitmapFactory.Options().apply {
                        inPreferredConfig = Bitmap.Config.ARGB_8888
                    }
                    BitmapFactory.decodeByteArray(bytes, binOffsetBase + offset, length, opts)
                }.getOrNull()
            } else null
            decodedImages.add(bmp)
        }

        val textureBitmaps = ArrayList<Bitmap?>(texturesJson.size)
        for (i in 0 until texturesJson.size) {
            val texObj = texturesJson[i].jsonObject
            val srcIdx = texObj["source"]?.jsonPrimitive?.intOrNull ?: -1
            textureBitmaps.add(decodedImages.getOrNull(srcIdx))
        }

        // 5. Parse Materials (supporting PBR, KHR_materials_unlit, and VRM MToon)
        val materialsJson = root["materials"]?.jsonArray ?: JsonArray(emptyList())
        val vrm0MatProps = vrm0Ext?.get("materialProperties")?.jsonArray
        val materials = ArrayList<VrmMaterial>(materialsJson.size.coerceAtLeast(1))

        for (i in 0 until materialsJson.size) {
            val mj = materialsJson[i].jsonObject
            val name = mj["name"]?.jsonPrimitive?.content ?: "mat_$i"
            val pbr = mj["pbrMetallicRoughness"]?.jsonObject

            val baseColor = pbr?.get("baseColorFactor")?.jsonArray?.let {
                floatArrayOf(
                    it[0].jsonPrimitive.floatOrNull ?: 1f,
                    it[1].jsonPrimitive.floatOrNull ?: 1f,
                    it[2].jsonPrimitive.floatOrNull ?: 1f,
                    it[3].jsonPrimitive.floatOrNull ?: 1f
                )
            } ?: floatArrayOf(1f, 1f, 1f, 1f)

            var texIndex = pbr?.get("baseColorTexture")?.jsonObject?.get("index")?.jsonPrimitive?.intOrNull ?: -1
            var alphaMode = mj["alphaMode"]?.jsonPrimitive?.content ?: "OPAQUE"
            val alphaCutoff = mj["alphaCutoff"]?.jsonPrimitive?.floatOrNull ?: 0.5f
            val doubleSided = mj["doubleSided"]?.jsonPrimitive?.booleanOrNull ?: false

            // Check VRM 0.x MToon materialProperties (matched by name first, then by index)
            val vrmMat = vrm0MatProps?.mapNotNull { it.jsonObject }?.firstOrNull {
                it["name"]?.jsonPrimitive?.content == name
            } ?: vrm0MatProps?.getOrNull(i)?.jsonObject

            var renderQueue = vrmMat?.get("renderQueue")?.jsonPrimitive?.intOrNull ?: 2000

            if (vrmMat != null) {
                val vrmMainTex = vrmMat["textureProperties"]?.jsonObject
                    ?.get("_MainTex")?.jsonPrimitive?.intOrNull ?: -1
                if (vrmMainTex >= 0) {
                    texIndex = vrmMainTex
                }
                if (alphaMode == "OPAQUE" && renderQueue >= 2450) {
                    alphaMode = if (renderQueue >= 3000) "BLEND" else "MASK"
                }
            }

            val lowName = name.lowercase()
            var isEyeOverlay = false
            when {
                "eyewhite" in lowName || "eye_white" in lowName -> {
                    renderQueue = 2000
                }
                "eyeiris" in lowName || "eye_iris" in lowName || "iris" in lowName -> {
                    renderQueue = 2200
                    isEyeOverlay = true
                    if (alphaMode == "OPAQUE") alphaMode = "MASK"
                }
                "eyehighlight" in lowName || "highlight" in lowName -> {
                    renderQueue = 3100
                    alphaMode = "BLEND"
                    isEyeOverlay = true
                }
                "eyeextra" in lowName || "eyelash" in lowName || "eyeline" in lowName -> {
                    renderQueue = 2450
                    if (alphaMode == "OPAQUE") alphaMode = "MASK"
                }
                "glasses" in lowName || "glass" in lowName || "lens" in lowName -> {
                    renderQueue = 3200
                    alphaMode = "BLEND"
                }
            }

            materials.add(
                VrmMaterial(
                    name = name,
                    baseColor = baseColor,
                    textureIndex = texIndex,
                    alphaMode = alphaMode,
                    alphaCutoff = alphaCutoff,
                    doubleSided = doubleSided,
                    renderQueue = renderQueue,
                    isEyeOverlay = isEyeOverlay
                )
            )
        }
        if (materials.isEmpty()) {
            materials.add(VrmMaterial("default"))
        }

        // 6. Parse Meshes & Primitives
        val meshesJson = root["meshes"]?.jsonArray ?: JsonArray(emptyList())
        val allPrimitives = ArrayList<VrmPrimitiveData>()

        for (meshIdx in 0 until meshesJson.size) {
            val meshObj = meshesJson[meshIdx].jsonObject
            val primsJson = meshObj["primitives"]?.jsonArray ?: continue

            val blinkTargetIdx = blinkMorphTargetByMesh[meshIdx] ?: -1
            val mouthTargetIdx = mouthMorphTargetByMesh[meshIdx] ?: -1

            for (pIdx in 0 until primsJson.size) {
                val primObj = primsJson[pIdx].jsonObject
                val attrs = primObj["attributes"]?.jsonObject ?: continue

                val posAccIdx = attrs["POSITION"]?.jsonPrimitive?.intOrNull ?: continue
                val normAccIdx = attrs["NORMAL"]?.jsonPrimitive?.intOrNull ?: -1
                val uvAccIdx = attrs["TEXCOORD_0"]?.jsonPrimitive?.intOrNull ?: -1
                val jointsAccIdx = attrs["JOINTS_0"]?.jsonPrimitive?.intOrNull ?: -1
                val weightsAccIdx = attrs["WEIGHTS_0"]?.jsonPrimitive?.intOrNull ?: -1
                val indicesAccIdx = primObj["indices"]?.jsonPrimitive?.intOrNull ?: -1
                val matIdx = (primObj["material"]?.jsonPrimitive?.intOrNull ?: 0).coerceIn(0, materials.lastIndex)

                val positions = readFloatAccessor(bytes, binOffsetBase, accessors, bufferViews, posAccIdx, 3)
                val vertexCount = positions.size / 3
                if (vertexCount == 0) continue

                val normals = if (normAccIdx >= 0) {
                    readFloatAccessor(bytes, binOffsetBase, accessors, bufferViews, normAccIdx, 3)
                } else {
                    FloatArray(vertexCount * 3) { idx -> if (idx % 3 == 2) -1f else 0f }
                }

                val uvs = if (uvAccIdx >= 0) {
                    readFloatAccessor(bytes, binOffsetBase, accessors, bufferViews, uvAccIdx, 2)
                } else {
                    FloatArray(vertexCount * 2)
                }

                val joints = if (jointsAccIdx >= 0) {
                    readJointsAccessor(bytes, binOffsetBase, accessors, bufferViews, jointsAccIdx, vertexCount)
                } else {
                    ShortArray(vertexCount * 4)
                }

                val weights = if (weightsAccIdx >= 0) {
                    readWeightsAccessor(bytes, binOffsetBase, accessors, bufferViews, weightsAccIdx, vertexCount)
                } else {
                    FloatArray(vertexCount * 4) { idx -> if (idx % 4 == 0) 1f else 0f }
                }

                val indices = if (indicesAccIdx >= 0) {
                    readIndicesAccessor(bytes, binOffsetBase, accessors, bufferViews, indicesAccIdx)
                } else {
                    IntArray(vertexCount) { it }
                }

                // Morph targets (blink & mouth 'aa')
                val targetsArr = primObj["targets"]?.jsonArray
                val morphBlinkDeltas = if (targetsArr != null && blinkTargetIdx in 0 until targetsArr.size) {
                    val tPosAcc = targetsArr[blinkTargetIdx].jsonObject["POSITION"]?.jsonPrimitive?.intOrNull ?: -1
                    if (tPosAcc >= 0) readFloatAccessor(bytes, binOffsetBase, accessors, bufferViews, tPosAcc, 3) else null
                } else null

                val morphMouthDeltas = if (targetsArr != null && mouthTargetIdx in 0 until targetsArr.size) {
                    val tPosAcc = targetsArr[mouthTargetIdx].jsonObject["POSITION"]?.jsonPrimitive?.intOrNull ?: -1
                    if (tPosAcc >= 0) readFloatAccessor(bytes, binOffsetBase, accessors, bufferViews, tPosAcc, 3) else null
                } else null

                allPrimitives.add(
                    VrmPrimitiveData(
                        meshIndex = meshIdx,
                        vertexCount = vertexCount,
                        positions = positions,
                        normals = normals,
                        uvs = uvs,
                        joints = joints,
                        weights = weights,
                        indices = indices,
                        materialIndex = matIdx,
                        morphBlinkDeltas = morphBlinkDeltas,
                        morphMouthDeltas = morphMouthDeltas
                    )
                )
            }
        }

        // Sort primitives by renderQueue first, then by alphaMode (OPAQUE -> MASK -> BLEND)
        val sortedPrimitives = allPrimitives.sortedWith(
            compareBy<VrmPrimitiveData> { prim ->
                materials[prim.materialIndex].renderQueue
            }.thenBy { prim ->
                when (materials[prim.materialIndex].alphaMode) {
                    "OPAQUE" -> 0
                    "MASK" -> 1
                    else -> 2
                }
            }
        )

        Log.i(
            TAG,
            "Parsed VRM/GLB successfully: ${nodes.size} nodes, ${sortedPrimitives.size} primitives, ${textureBitmaps.size} textures, ${humanoidBones.size} humanoid bones"
        )

        return Result.success(
            ParsedVrmModel(
                nodes = nodes,
                rootNodes = rootNodes,
                skins = skins,
                materials = materials,
                textures = textureBitmaps,
                primitives = sortedPrimitives,
                humanoidBones = humanoidBones,
                isVrm1 = isVrm1
            )
        )
    }

    private fun readFloatAccessor(
        bytes: ByteArray,
        binOffsetBase: Int,
        accessors: JsonArray,
        bufferViews: JsonArray,
        accessorIdx: Int,
        numComponents: Int
    ): FloatArray {
        val acc = accessors[accessorIdx].jsonObject
        val count = acc["count"]?.jsonPrimitive?.intOrNull ?: 0
        val out = FloatArray(count * numComponents)
        if (count == 0 || binOffsetBase == 0) return out

        val bvIdx = acc["bufferView"]?.jsonPrimitive?.intOrNull ?: -1
        val accByteOffset = acc["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0
        val componentType = acc["componentType"]?.jsonPrimitive?.intOrNull ?: 5126

        if (bvIdx >= 0) {
            val bv = bufferViews[bvIdx].jsonObject
            val bvOffset = bv["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0
            val byteStride = bv["byteStride"]?.jsonPrimitive?.intOrNull ?: (numComponents * 4)
            val startPos = binOffsetBase + bvOffset + accByteOffset

            val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
            for (i in 0 until count) {
                val elemPos = startPos + i * byteStride
                if (elemPos + numComponents * 4 > bytes.size) break
                for (c in 0 until numComponents) {
                    out[i * numComponents + c] = when (componentType) {
                        5126 -> buf.getFloat(elemPos + c * 4)
                        else -> 0f
                    }
                }
            }
        }

        // Support glTF sparse accessors (frequently used by VRoid Studio for blink & mouth blend shapes!)
        val sparseObj = acc["sparse"]?.jsonObject
        if (sparseObj != null) {
            val sparseCount = sparseObj["count"]?.jsonPrimitive?.intOrNull ?: 0
            val indicesObj = sparseObj["indices"]?.jsonObject
            val valuesObj = sparseObj["values"]?.jsonObject

            if (sparseCount > 0 && indicesObj != null && valuesObj != null) {
                val idxBv = bufferViews[indicesObj["bufferView"]!!.jsonPrimitive.intOrNull!!].jsonObject
                val idxOffset = binOffsetBase +
                        (idxBv["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0) +
                        (indicesObj["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0)
                val idxCompType = indicesObj["componentType"]?.jsonPrimitive?.intOrNull ?: 5123

                val valBv = bufferViews[valuesObj["bufferView"]!!.jsonPrimitive.intOrNull!!].jsonObject
                val valOffset = binOffsetBase +
                        (valBv["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0) +
                        (valuesObj["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0)

                val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
                for (s in 0 until sparseCount) {
                    val targetVertexIdx = when (idxCompType) {
                        5121 -> bytes[idxOffset + s].toInt() and 0xFF
                        5123 -> buf.getShort(idxOffset + s * 2).toInt() and 0xFFFF
                        5125 -> buf.getInt(idxOffset + s * 4)
                        else -> 0
                    }
                    if (targetVertexIdx in 0 until count) {
                        val vPos = valOffset + s * numComponents * 4
                        if (vPos + numComponents * 4 <= bytes.size) {
                            for (c in 0 until numComponents) {
                                out[targetVertexIdx * numComponents + c] = buf.getFloat(vPos + c * 4)
                            }
                        }
                    }
                }
            }
        }

        return out
    }

    private fun readJointsAccessor(
        bytes: ByteArray,
        binOffsetBase: Int,
        accessors: JsonArray,
        bufferViews: JsonArray,
        accessorIdx: Int,
        vertexCount: Int
    ): ShortArray {
        val acc = accessors[accessorIdx].jsonObject
        val count = (acc["count"]?.jsonPrimitive?.intOrNull ?: vertexCount).coerceAtMost(vertexCount)
        val out = ShortArray(vertexCount * 4)
        val bvIdx = acc["bufferView"]?.jsonPrimitive?.intOrNull ?: return out
        val accByteOffset = acc["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0
        val componentType = acc["componentType"]?.jsonPrimitive?.intOrNull ?: 5121

        val bv = bufferViews[bvIdx].jsonObject
        val bvOffset = bv["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0
        val elemBytes = if (componentType == 5123) 8 else 4
        val byteStride = bv["byteStride"]?.jsonPrimitive?.intOrNull ?: elemBytes
        val startPos = binOffsetBase + bvOffset + accByteOffset

        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        for (i in 0 until count) {
            val pos = startPos + i * byteStride
            if (pos + elemBytes > bytes.size) break
            for (c in 0 until 4) {
                out[i * 4 + c] = if (componentType == 5123) {
                    buf.getShort(pos + c * 2)
                } else {
                    (bytes[pos + c].toInt() and 0xFF).toShort()
                }
            }
        }
        return out
    }

    private fun readWeightsAccessor(
        bytes: ByteArray,
        binOffsetBase: Int,
        accessors: JsonArray,
        bufferViews: JsonArray,
        accessorIdx: Int,
        vertexCount: Int
    ): FloatArray {
        val acc = accessors[accessorIdx].jsonObject
        val componentType = acc["componentType"]?.jsonPrimitive?.intOrNull ?: 5126
        if (componentType == 5126) {
            return readFloatAccessor(bytes, binOffsetBase, accessors, bufferViews, accessorIdx, 4)
        }

        val count = (acc["count"]?.jsonPrimitive?.intOrNull ?: vertexCount).coerceAtMost(vertexCount)
        val out = FloatArray(vertexCount * 4)
        val bvIdx = acc["bufferView"]?.jsonPrimitive?.intOrNull ?: return out
        val accByteOffset = acc["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0
        val bv = bufferViews[bvIdx].jsonObject
        val bvOffset = bv["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0
        val elemBytes = if (componentType == 5123) 8 else 4
        val byteStride = bv["byteStride"]?.jsonPrimitive?.intOrNull ?: elemBytes
        val startPos = binOffsetBase + bvOffset + accByteOffset

        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        for (i in 0 until count) {
            val pos = startPos + i * byteStride
            if (pos + elemBytes > bytes.size) break
            for (c in 0 until 4) {
                out[i * 4 + c] = if (componentType == 5123) {
                    (buf.getShort(pos + c * 2).toInt() and 0xFFFF) / 65535f
                } else {
                    (bytes[pos + c].toInt() and 0xFF) / 255f
                }
            }
        }
        return out
    }

    private fun readIndicesAccessor(
        bytes: ByteArray,
        binOffsetBase: Int,
        accessors: JsonArray,
        bufferViews: JsonArray,
        accessorIdx: Int
    ): IntArray {
        val acc = accessors[accessorIdx].jsonObject
        val count = acc["count"]?.jsonPrimitive?.intOrNull ?: 0
        val out = IntArray(count)
        val bvIdx = acc["bufferView"]?.jsonPrimitive?.intOrNull ?: return out
        val accByteOffset = acc["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0
        val componentType = acc["componentType"]?.jsonPrimitive?.intOrNull ?: 5123

        val bv = bufferViews[bvIdx].jsonObject
        val bvOffset = bv["byteOffset"]?.jsonPrimitive?.intOrNull ?: 0
        val startPos = binOffsetBase + bvOffset + accByteOffset
        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)

        for (i in 0 until count) {
            out[i] = when (componentType) {
                5121 -> bytes[startPos + i].toInt() and 0xFF
                5123 -> buf.getShort(startPos + i * 2).toInt() and 0xFFFF
                5125 -> buf.getInt(startPos + i * 4)
                else -> i
            }
        }
        return out
    }

    fun eulerToQuaternion(rx: Float, ry: Float, rz: Float, out: FloatArray) {
        val cx = cos(rx * 0.5f)
        val sx = sin(rx * 0.5f)
        val cy = cos(ry * 0.5f)
        val sy = sin(ry * 0.5f)
        val cz = cos(rz * 0.5f)
        val sz = sin(rz * 0.5f)

        // XYZ order (matching Three.js default Euler order)
        out[0] = sx * cy * cz + cx * sy * sz
        out[1] = cx * sy * cz - sx * cy * sz
        out[2] = cx * cy * sz + sx * sy * cz
        out[3] = cx * cy * cz - sx * sy * sz
    }

    fun multiplyQuaternions(a: FloatArray, b: FloatArray, out: FloatArray) {
        val ax = a[0]; val ay = a[1]; val az = a[2]; val aw = a[3]
        val bx = b[0]; val by = b[1]; val bz = b[2]; val bw = b[3]

        out[0] = ax * bw + aw * bx + ay * bz - az * by
        out[1] = ay * bw + aw * by + az * bx - ax * bz
        out[2] = az * bw + aw * bz + ax * by - ay * bx
        out[3] = aw * bw - ax * bx - ay * by - az * bz
    }

    fun trsToMatrix(t: FloatArray, q: FloatArray, s: FloatArray, out: FloatArray) {
        val x = q[0]; val y = q[1]; val z = q[2]; val w = q[3]
        val x2 = x + x; val y2 = y + y; val z2 = z + z
        val xx = x * x2; val xy = x * y2; val xz = x * z2
        val yy = y * y2; val yz = y * z2; val zz = z * z2
        val wx = w * x2; val wy = w * y2; val wz = w * z2

        val sx = s[0]; val sy = s[1]; val sz = s[2]

        out[0] = (1f - (yy + zz)) * sx
        out[1] = (xy + wz) * sx
        out[2] = (xz - wy) * sx
        out[3] = 0f

        out[4] = (xy - wz) * sy
        out[5] = (1f - (xx + zz)) * sy
        out[6] = (yz + wx) * sy
        out[7] = 0f

        out[8] = (xz + wy) * sz
        out[9] = (yz - wx) * sz
        out[10] = (1f - (xx + yy)) * sz
        out[11] = 0f

        out[12] = t[0]
        out[13] = t[1]
        out[14] = t[2]
        out[15] = 1f
    }
}

