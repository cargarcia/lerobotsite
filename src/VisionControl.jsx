import React, { useEffect, useRef, useState } from 'react';
import { Holistic, POSE_CONNECTIONS, HAND_CONNECTIONS } from '@mediapipe/holistic';
import * as cam from '@mediapipe/camera_utils';
import { drawConnectors, drawLandmarks } from '@mediapipe/drawing_utils';

const VisionControl = ({ onMove, active }) => {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const [status, setStatus] = useState('Désactivé');
    const [landmarks, setLandmarks] = useState(null);

    const lastSentTime = useRef(0);

    useEffect(() => {
        if (!active) {
            setStatus('Désactivé');
            return;
        }

        const canvasElement = canvasRef.current;
        const canvasCtx = canvasElement.getContext('2d');

        setStatus('Initialisation...');
        const holistic = new Holistic({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/holistic/${file}`,
        });

        holistic.setOptions({
            modelComplexity: 1,
            smoothLandmarks: true,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        holistic.onResults((results) => {
            // Draw visualization
            canvasCtx.save();
            canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

            // 1. Draw Arm only (Shoulders 11/12, Elbows 13/14, Wrists 15/16)
            if (results.poseLandmarks) {
                const armIndices = [11, 12, 13, 14, 15, 16];
                const armLandmarks = results.poseLandmarks.map((lm, i) =>
                    armIndices.includes(i) ? lm : { x: -1, y: -1, z: -1, visibility: 0 }
                );

                // Custom connectors for just the arms
                const armConnections = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12]];

                drawConnectors(canvasCtx, armLandmarks, armConnections,
                    { color: '#f9d71c', lineWidth: 4 });
                drawLandmarks(canvasCtx, armLandmarks, { color: '#3b82f6', lineWidth: 1, radius: 4 });

                setStatus('Tracking Bras Actif');
                processPosture(results);
            }

            // 2. Filter Hand landmarks (Wrist 0, Thumb 1-4, Index 5-8)
            const drawFilteredHand = (handLandmarks, color) => {
                if (!handLandmarks) return;
                const handIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8];
                const filteredLM = handLandmarks.map((lm, i) =>
                    handIndices.includes(i) ? lm : { x: -1, y: -1, z: -1 }
                );
                // Connections for Thumb (0-4) and Index (0-5-8)
                const handConnections = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8]];

                drawConnectors(canvasCtx, filteredLM, handConnections, { color, lineWidth: 2 });
                drawLandmarks(canvasCtx, filteredLM, { color: '#ffffff', lineWidth: 1, radius: 2 });
            };

            drawFilteredHand(results.rightHandLandmarks, '#ec4899');
            drawFilteredHand(results.leftHandLandmarks, '#8b5cf6');

            if (!results.poseLandmarks && !results.rightHandLandmarks && !results.leftHandLandmarks) {
                setStatus('Sujet non détecté');
            }

            canvasCtx.restore();
        });

        const camera = new cam.Camera(videoRef.current, {
            onFrame: async () => {
                await holistic.send({ image: videoRef.current });
            },
            width: 640,
            height: 480
        });

        camera.start();

        return () => {
            camera.stop();
            holistic.close();
        };
    }, [active]);

    const calculateAngle = (a, b, c) => {
        const x1 = a.x - b.x;
        const y1 = a.y - b.y;
        const x2 = c.x - b.x;
        const y2 = c.y - b.y;

        const dot = x1 * x2 + y1 * y2;
        const mag1 = Math.sqrt(x1 * x1 + y1 * y1);
        const mag2 = Math.sqrt(x2 * x2 + y2 * y2);

        if (mag1 === 0 || mag2 === 0) return 0;

        const angle = Math.acos(dot / (mag1 * mag2));
        return angle * (180 / Math.PI);
    };

    const processPosture = (results) => {
        const pose = results.poseLandmarks;
        if (!pose) return;

        const now = Date.now();
        if (now - lastSentTime.current < 80) return; // 12Hz update rate
        lastSentTime.current = now;

        // Use Right Side by default for control
        const rShoulder = pose[12];
        const rElbow = pose[14];
        const rWrist = pose[16];
        const lShoulder = pose[11]; // For relative torso ref

        // --- Joint 1 & 2 (Shoulder Pan/Lift) ---
        // Pan: Relative horizontal position of wrist from shoulder
        // Lift: Relative vertical position of wrist from shoulder
        // Normalize coordinates (centered on shoulder)
        const dx = (1 - rWrist.x) - (1 - rShoulder.x); // Mirrored X
        const dy = rWrist.y - rShoulder.y;

        // Map to 0-4095 (2048 is neutral)
        const pan = Math.min(4095, Math.max(0, 2048 + dx * 4000));
        const lift = Math.min(4095, Math.max(0, 2048 + dy * 4000));

        // --- Joint 3 (Elbow) ---
        // Angle between Shoulder-Elbow and Elbow-Wrist
        const elbowAngle = calculateAngle(rShoulder, rElbow, rWrist);
        // Map 0-180 deg to pulses. Flexed (0) to Extended (180).
        // Robot typically flexes around 2048 center.
        const elbow = Math.min(4095, Math.max(0, (180 - elbowAngle) * (4095 / 180)));

        // --- Joint 4 & 5 (Wrist) ---
        // Simplified mapping or neutral for now if hand tracking is unstable
        const flex = 2048;
        const roll = 2048;

        // --- Joint 6 (Gripper) ---
        let gripper = 2048; // Default
        const hand = results.rightHandLandmarks;
        if (hand) {
            const thumbTip = hand[4];
            const indexTip = hand[8];
            const gripDist = Math.sqrt(Math.pow(thumbTip.x - indexTip.x, 2) + Math.pow(thumbTip.y - indexTip.y, 2));
            gripper = Math.min(4095, Math.max(0, (gripDist - 0.05) * 4095 / 0.1));
        }

        onMove({
            "1": Math.round(pan),
            "2": Math.round(lift),
            "3": Math.round(elbow),
            "4": flex,
            "5": roll,
            "6": Math.round(gripper)
        });
    };

    return (
        <div style={{ position: 'relative', width: '320px', height: '240px', background: '#000', borderRadius: '12px', overflow: 'hidden', border: '2px solid #ec4899' }}>
            <video
                ref={videoRef}
                style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
                autoPlay
                playsInline
                muted
            />
            <canvas
                ref={canvasRef}
                width="320"
                height="240"
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
            />
            <div style={{ position: 'absolute', top: '10px', left: '10px', background: 'rgba(0,0,0,0.6)', color: 'white', padding: '4px 10px', borderRadius: '20px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: status.includes('Actif') ? '#22c55e' : '#eab308' }} />
                {status}
            </div>
            <div style={{ position: 'absolute', bottom: '10px', left: '10px', color: 'rgba(255,255,255,0.7)', fontSize: '10px', background: 'rgba(0,0,0,0.4)', padding: '2px 6px', borderRadius: '4px' }}>
                Mode: Épaule + Coude + Main
            </div>
        </div>
    );
};

export default VisionControl;
