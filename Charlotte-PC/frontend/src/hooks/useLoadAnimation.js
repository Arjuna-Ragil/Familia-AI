import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { mixamoVRMRigMap } from '../utils/mixamoVRMRigMap';

export async function loadMixamoAnimation( url, vrm ) {

	const loader = new FBXLoader();
	const asset = await loader.loadAsync(url);
	const clip = THREE.AnimationClip.findByName(asset.animations, 'mixamo.com');
	const tracks = [];
	const restRotationInverse = new THREE.Quaternion();
	const parentRestWorldRotation = new THREE.Quaternion();
	const _quatA = new THREE.Quaternion();
	const motionHipsHeight = asset.getObjectByName('mixamorigHips').position.y;
	const vrmHipsHeight = vrm.humanoid.normalizedRestPose.hips.position[1];
	const hipsPositionScale = vrmHipsHeight / motionHipsHeight;
	clip.tracks.forEach((track) => {
		const trackSplitted = track.name.split('.');
		let mixamoRigName = trackSplitted[0];

		const match = mixamoRigName.match(/mixamorig[a-zA-Z0-9_]+/);
		if (match) {
			mixamoRigName = match[0];
		}

		const vrmBoneName = mixamoVRMRigMap[mixamoRigName];
		const vrmNodeName = vrm.humanoid?.getNormalizedBoneNode(vrmBoneName)?.name;
		const mixamoRigNode = asset.getObjectByName(mixamoRigName) || asset.getObjectByName(trackSplitted[0]);

		if (vrmNodeName != null) {
			const propertyName = trackSplitted[1];
			mixamoRigNode.getWorldQuaternion(restRotationInverse).invert();
			mixamoRigNode.parent.getWorldQuaternion(parentRestWorldRotation);

			if (track instanceof THREE.QuaternionKeyframeTrack) {
				for (let i = 0; i < track.values.length; i += 4) {
					const flatQuaternion = track.values.slice(i, i + 4);
					_quatA.fromArray(flatQuaternion);
					_quatA
						.premultiply(parentRestWorldRotation)
						.multiply(restRotationInverse);
					_quatA.toArray(flatQuaternion);
					flatQuaternion.forEach((v, index) => {
						track.values[index + i] = v;
					});
				}
				tracks.push(
					new THREE.QuaternionKeyframeTrack(
						`${vrmNodeName}.${propertyName}`,
						track.times,
						track.values.map((v_1, i_1) => (vrm.meta?.metaVersion === '0' && i_1 % 2 === 0 ? -v_1 : v_1))));
			} else if (track instanceof THREE.VectorKeyframeTrack) {
				const value = track.values.map((v_2, i_2) => (vrm.meta?.metaVersion === '0' && i_2 % 3 !== 1 ? -v_2 : v_2) * hipsPositionScale);
				tracks.push(new THREE.VectorKeyframeTrack(`${vrmNodeName}.${propertyName}`, track.times, value));
			}
		}
	});
	return new THREE.AnimationClip('vrmAnimation', clip.duration, tracks);
}