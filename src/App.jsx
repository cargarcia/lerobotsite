import React, { useState, useRef, Suspense, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import VisionControl from './VisionControl';
import { Canvas, useFrame, useThree, extend } from '@react-three/fiber';
import { OrbitControls as OrbitControlsImpl } from 'three/examples/jsm/controls/OrbitControls';
import * as THREE from 'three';
import {
    Bot,
    Settings,
    Play,
    PlusCircle,
    Cpu,
    Database,
    Activity,
    Terminal,
    ChevronRight,
    Shield,
    Zap,
    LayoutDashboard,
    Box as BoxIcon,
    Link as LinkIcon,
    Monitor,
    MousePointer2,
    GripVertical
} from 'lucide-react';
import './index.css';

// Extend Three.js controls
extend({ OrbitControls: OrbitControlsImpl });

// --- 3D COMPONENTS ---

// Custom OrbitControls
const OrbitControls = (props) => {
    const { camera, gl } = useThree();
    const controlsRef = useRef();

    useFrame(() => controlsRef.current?.update());

    return (
        <orbitControls
            ref={controlsRef}
            args={[camera, gl.domElement]}
            {...props}
        />
    );
};

// Custom Grid Helper
const GridHelper = () => {
    return <gridHelper args={[20, 20, 0x3b82f6, 0x1a1a2e]} position={[0, -0.01, 0]} />;
};

// Animated Data Flow Line (Native Line)
const DataFlow = ({ start, end, active, speed = 1, color = "#3b82f6" }) => {
    const lineRef = useRef();

    // Use a simple BufferGeometry for the line
    const points = useMemo(() => {
        const p = [];
        for (let i = 0; i <= 20; i++) {
            const t = i / 20;
            const x = THREE.MathUtils.lerp(start[0], end[0], t);
            const y = THREE.MathUtils.lerp(start[1], end[1], t) + Math.sin(t * Math.PI) * 0.5;
            const z = THREE.MathUtils.lerp(start[2], end[2], t);
            p.push(x, y, z);
        }
        return new Float32Array(p);
    }, [start, end]);

    useFrame((state) => {
        if (active && lineRef.current) {
            // Simple dash animation logic would go here, but native Line doesn't support dash offset easily without ShaderMaterial
            // For simplicity, we'll pulse opacity or color
            lineRef.current.material.opacity = 0.5 + Math.sin(state.clock.elapsedTime * speed * 5) * 0.3;
        }
    });

    if (!active) return null;

    return (
        <line ref={lineRef}>
            <bufferGeometry>
                <bufferAttribute
                    attach="attributes-position"
                    count={points.length / 3}
                    array={points}
                    itemSize={3}
                />
            </bufferGeometry>
            <lineBasicMaterial color={color} transparent opacity={0.8} linewidth={2} />
        </line>
    );
};

// Simple HTML Label Component (Replacing Drei Text)
const HtmlLabel = ({ position, children, style = {} }) => {
    // This is a placeholder. In a real app we'd project 3D to 2D.
    // For now, we omit the 3D text or rely on UI overlay. 
    // Implementing 3D->2D projection manually is verbose.
    // We will skip rendering 3D text for now to solve the immediate "virus" issue and ensure stability.
    // If needed, we can add a Billboard with canvas texture later.
    return null;
};


// Workstation (PC) Component
const Workstation = ({ position }) => (
    <group position={position}>
        {/* Case */}
        <mesh position={[0, 0.4, 0]}>
            <boxGeometry args={[0.5, 0.8, 0.6]} />
            <meshStandardMaterial color="#111" metalness={0.9} roughness={0.1} />
        </mesh>
        {/* Screen */}
        <mesh position={[0, 0.5, 0.31]}>
            <planeGeometry args={[0.4, 0.3]} />
            <meshStandardMaterial color="#3b82f6" emissive="#3b82f6" emissiveIntensity={2} />
        </mesh>
    </group>
);

// USB Controller Component
const Controller = ({ position, color = "#222" }) => (
    <group position={position}>
        <mesh>
            <boxGeometry args={[0.4, 0.1, 0.3]} />
            <meshStandardMaterial color={color} />
        </mesh>
        <rectAreaLight position={[0, 0.06, 0]} width={0.3} height={0.2} intensity={5} color="#3b82f6" />
    </group>
);

// Robot Segment Component
const RobotSegment = ({ length, radius = 0.1, color = "#f9d71c", opacity = 0.8 }) => (
    <mesh position={[0, length / 2, 0]}>
        <cylinderGeometry args={[radius * 0.8, radius, length, 16]} />
        <meshStandardMaterial
            color={color}
            metalness={0.8}
            roughness={0.2}
            transparent
            opacity={opacity}
        />
    </mesh>
);

// Joint Component
const Joint = ({ radius = 0.15, color = "#3b82f6" }) => (
    <mesh>
        <sphereGeometry args={[radius, 16, 16]} />
        <meshStandardMaterial color={color} metalness={0.9} roughness={0.1} />
    </mesh>
);

// Main Robot Model Component
const RobotModel = ({ joints, color = "#f9d71c", label = "Robot" }) => {
    return (
        <group>
            {/* Base */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.5, 0.6, 0.2, 32]} />
                <meshStandardMaterial color="#1a1a1a" />
            </mesh>

            {/* Joint 1: Shoulder Pan (Yaw) */}
            <group rotation={[0, THREE.MathUtils.degToRad(joints.pan), 0]}>
                <Joint />
                <RobotSegment length={0.5} color="#2a2a2a" />

                {/* Joint 2: Shoulder Lift (Pitch) */}
                <group position={[0, 0.5, 0]} rotation={[0, 0, THREE.MathUtils.degToRad(joints.lift)]}>
                    <Joint radius={0.12} />
                    <RobotSegment length={1.5} color={color} />

                    {/* Joint 3: Elbow Flex (Pitch) */}
                    <group position={[0, 1.5, 0]} rotation={[0, 0, THREE.MathUtils.degToRad(joints.elbow)]}>
                        <Joint radius={0.12} />
                        <RobotSegment length={1.5} color={color} />

                        {/* Joint 4: Wrist Flex (Pitch) */}
                        <group position={[0, 1.5, 0]} rotation={[0, 0, THREE.MathUtils.degToRad(joints.wrist_flex)]}>
                            <Joint radius={0.1} />
                            <RobotSegment length={0.6} color="#3b82f6" />

                            {/* Joint 5: Wrist Roll (Roll) */}
                            <group position={[0, 0.6, 0]} rotation={[THREE.MathUtils.degToRad(joints.wrist_roll), 0, 0]}>
                                <Joint radius={0.08} color="#ffffff" />

                                {/* Gripper (Schematic) */}
                                <group position={[0, 0.2, 0]}>
                                    <mesh position={[-0.1 - (joints.gripper / 500), 0.2, 0]}>
                                        <boxGeometry args={[0.02, 0.4, 0.1]} />
                                        <meshStandardMaterial color={color} />
                                    </mesh>
                                    <mesh position={[0.1 + (joints.gripper / 500), 0.2, 0]}>
                                        <boxGeometry args={[0.02, 0.4, 0.1]} />
                                        <meshStandardMaterial color={color} />
                                    </mesh>
                                </group>
                            </group>
                        </group>
                    </group>
                </group>
            </group>
        </group>
    );
};

const Robot3DViewer = ({ connected, physicalMotors, onManualMove }) => {
    const [controlMode, setControlMode] = useState('mirror'); // 'mirror', 'manual', or 'vision'
    const [leaderJoints, setLeaderJoints] = useState({
        pan: 0, lift: 45, elbow: -90, wrist_flex: 45, wrist_roll: 0, gripper: 50
    });
    const [followerJointsManual, setFollowerJointsManual] = useState({
        pan: 0, lift: 45, elbow: -90, wrist_flex: 45, wrist_roll: 0, gripper: 50
    });

    const followerJoints = useMemo(() => {
        if (controlMode === 'mirror') return leaderJoints;

        // If connected and in manual mode, we could sync FROM physical
        // but for now let's keep it as the source of truth for physical
        return followerJointsManual;
    }, [controlMode, leaderJoints, followerJointsManual]);

    useEffect(() => {
        if (connected && controlMode !== 'manual') {
            const mapPulseToDeg = (pulse) => (pulse - 2048) * (360 / 4096);
            const mapPulseToGripper = (pulse) => (pulse / 40.95);
            setFollowerJointsManual({
                pan: mapPulseToDeg(physicalMotors["1"] || 2048),
                lift: mapPulseToDeg(physicalMotors["2"] || 2048),
                elbow: mapPulseToDeg(physicalMotors["3"] || 2048),
                wrist_flex: mapPulseToDeg(physicalMotors["4"] || 2048),
                wrist_roll: mapPulseToDeg(physicalMotors["5"] || 2048),
                gripper: mapPulseToGripper(physicalMotors["6"] || 2048),
            });
        }
    }, [physicalMotors, connected, controlMode]);

    const handleManualJointChange = (joint, value) => {
        const newJoints = { ...followerJointsManual, [joint]: value };
        setFollowerJointsManual(newJoints);

        if (connected && controlMode === 'manual' && onManualMove) {
            // Map 3D deg to motor pulses
            const mapDegToPulse = (deg) => Math.round(2048 + (deg * (4096 / 360)));
            const mapGripperToPulse = (val) => Math.round(val * 40.95);
            const motorCmd = {
                "1": mapDegToPulse(newJoints.pan),
                "2": mapDegToPulse(newJoints.lift),
                "3": mapDegToPulse(newJoints.elbow),
                "4": mapDegToPulse(newJoints.wrist_flex),
                "5": mapDegToPulse(newJoints.wrist_roll),
                "6": mapGripperToPulse(newJoints.gripper),
            };
            onManualMove(motorCmd);
        }
    };

    const handleReset = () => {
        const resetPose = { pan: 0, lift: 45, elbow: -90, wrist_flex: 45, wrist_roll: 0, gripper: 50 };
        setLeaderJoints(resetPose);
        setFollowerJointsManual(resetPose);
    };

    return (
        <div className="main-content visualizer-container">
            <div className="header">
                <h1>Visualisation Téléopération</h1>
                <p>Chaîne complète Leader-PC-Follower. Mode miroir ou contrôle manuel indépendant.</p>
            </div>

            <div className="canvas-container">
                <Canvas shadows>
                    <perspectiveCamera makeDefault position={[0, 8, 12]} fov={45} />
                    <OrbitControls makeDefault minDistance={5} maxDistance={20} />

                    <ambientLight intensity={0.5} />
                    <spotLight position={[10, 15, 10]} angle={0.3} penumbra={1} intensity={1.5} castShadow />
                    <pointLight position={[-10, 5, -10]} intensity={0.5} />

                    <Suspense fallback={null}>
                        {/* Infrastructure */}
                        <Workstation position={[0, 0, -3]} />
                        <Controller position={[-4, 0, 0]} />
                        <Controller position={[4, 0, 0]} />

                        {/* Data Flows */}
                        <DataFlow start={[-4, 0, 0]} end={[0, 0, -3]} active={true} speed={2} />
                        <DataFlow start={[0, 0, -3]} end={[4, 0, 0]} active={controlMode === 'mirror'} speed={2} color="#f9d71c" />

                        {/* Robots */}
                        <group position={[-4, 0, 0]}>
                            <RobotModel joints={leaderJoints} color="#ffffff" label="Leader Arm (Master)" />
                        </group>
                        <group position={[4, 0, 0]}>
                            <RobotModel joints={followerJoints} color="#f9d71c" label="Follower Arm (Slave)" />
                        </group>

                        {/* Helpers */}
                        <GridHelper />

                    </Suspense>
                </Canvas>

                <motion.div
                    drag
                    dragMomentum={false}
                    className="controls-overlay draggable-panel"
                    style={{ top: '1.5rem', left: '1.5rem', right: 'auto', cursor: 'grab' }}
                    whileDrag={{ cursor: 'grabbing', scale: 1.02 }}
                >
                    <div className="drag-handle" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', pb: '0.5rem', cursor: 'move' }}>
                        <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <Activity size={18} className="text-primary" /> Contrôle Leader
                        </h3>
                        <GripVertical size={16} style={{ color: 'var(--text-secondary)' }} />
                    </div>
                    {Object.keys(leaderJoints).map(joint => (
                        <div className="control-group" key={joint}>
                            <label>{joint.replace('_', ' ')} <span>{leaderJoints[joint]}{joint === 'gripper' ? '%' : '°'}</span></label>
                            <input
                                type="range"
                                min={joint === 'gripper' ? "0" : "-180"}
                                max={joint === 'gripper' ? "100" : "180"}
                                value={leaderJoints[joint]}
                                onChange={(e) => setLeaderJoints({ ...leaderJoints, [joint]: parseInt(e.target.value) })}
                                className="slider-input"
                            />
                        </div>
                    ))}
                </motion.div>

                <motion.div
                    drag
                    dragMomentum={false}
                    className="controls-overlay draggable-panel"
                    style={{ cursor: 'grab' }}
                    whileDrag={{ cursor: 'grabbing', scale: 1.02 }}
                >
                    <div className="drag-handle" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', pb: '0.5rem', cursor: 'move' }}>
                        <h3 style={{ margin: 0 }}>Mode de Fonctionnement</h3>
                        <GripVertical size={16} style={{ color: 'var(--text-secondary)' }} />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginBottom: '1rem' }}>
                        <button
                            className={`btn ${controlMode === 'mirror' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setControlMode('mirror')}
                            style={{ flex: 1, fontSize: '0.75rem', padding: '0.4rem' }}
                        >
                            <LinkIcon size={14} style={{ marginRight: '0.2rem' }} /> Miroir
                        </button>
                        <button
                            className={`btn ${controlMode === 'manual' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setControlMode('manual')}
                            style={{ flex: 1, fontSize: '0.75rem', padding: '0.4rem' }}
                        >
                            <MousePointer2 size={14} style={{ marginRight: '0.2rem' }} /> Manuel
                        </button>
                        <button
                            className={`btn ${controlMode === 'vision' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setControlMode('vision')}
                            style={{ flex: 1, fontSize: '0.75rem', padding: '0.4rem' }}
                        >
                            <Zap size={14} style={{ marginRight: '0.2rem' }} /> Vision
                        </button>
                    </div>

                    {controlMode === 'manual' && (
                        <>
                            <h3 style={{ marginBottom: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>Contrôle Follower</h3>
                            {Object.keys(followerJointsManual).map(joint => (
                                <div className="control-group" key={joint}>
                                    <label>{joint.replace('_', ' ')} <span>{followerJointsManual[joint]}{joint === 'gripper' ? '%' : '°'}</span></label>
                                    <input
                                        type="range"
                                        min={joint === 'gripper' ? "0" : "-180"}
                                        max={joint === 'gripper' ? "100" : "180"}
                                        value={followerJointsManual[joint]}
                                        onChange={(e) => handleManualJointChange(joint, parseInt(e.target.value))}
                                        className="slider-input"
                                    />
                                </div>
                            ))}
                        </>
                    )}

                    <button className="btn btn-secondary" onClick={handleReset} style={{ marginTop: '0.5rem', width: '100%' }}>
                        Réinitialiser Tout
                    </button>
                </motion.div>

                <div className="visualizer-info">
                    <div className="info-dot" style={{ background: controlMode === 'mirror' ? '#f9d71c' : controlMode === 'vision' ? '#ec4899' : '#3b82f6' }}></div>
                    {controlMode === 'mirror' ? 'Chaîne de Télé opération Activer : Leader -> Follower' :
                        controlMode === 'vision' ? 'Contrôle par Vision (Main) Actif' : 'Contrôle Manuel Indépendant'}
                </div>

                {/* Vision Control Overlay */}
                <AnimatePresence>
                    {controlMode === 'vision' && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.8, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.8, y: 20 }}
                            style={{
                                position: 'absolute',
                                bottom: '80px',
                                left: '50%',
                                x: '-50%',
                                zIndex: 100
                            }}
                        >
                            <VisionControl
                                active={controlMode === 'vision'}
                                onMove={(cmd) => {
                                    // 1. Sync physical robot
                                    if (connected && onManualMove) {
                                        onManualMove(cmd);
                                    }

                                    // 2. Sync 3D Visualizer (convert pulses to degrees)
                                    const mapPulseToDeg = (pulse) => (pulse - 2048) * (360 / 4096);
                                    const mapPulseToGripper = (pulse) => (pulse / 40.95);

                                    setFollowerJointsManual({
                                        pan: mapPulseToDeg(cmd["1"]),
                                        lift: mapPulseToDeg(cmd["2"]),
                                        elbow: mapPulseToDeg(cmd["3"]),
                                        wrist_flex: mapPulseToDeg(cmd["4"]),
                                        wrist_roll: mapPulseToDeg(cmd["5"]),
                                        gripper: mapPulseToGripper(cmd["6"]),
                                    });
                                }}
                            />
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
};

// --- REST OF THE PORTAL COMPONENTS ---

const Sidebar = ({ activeTab, setActiveTab }) => {
    const menuItems = [
        { id: 'dashboard', icon: LayoutDashboard, label: 'Tableau de Bord' },
        { id: 'visualizer', icon: BoxIcon, label: 'Visualisation 3D' },
        { id: 'hardware', icon: Settings, label: 'Matériel & Setup' },
        { id: 'control', icon: Play, label: 'Contrôle & Inférence' },
        { id: 'lab', icon: Database, label: 'AI Lab & Datasets' },
    ];

    return (
        <div className="sidebar">
            <div className="logo">
                <Bot size={32} />
                <span>LeRobot Portal</span>
            </div>

            <nav className="nav-links">
                {menuItems.map((item) => (
                    <div
                        key={item.id}
                        className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                        onClick={() => setActiveTab(item.id)}
                    >
                        <item.icon size={20} />
                        {item.label}
                    </div>
                ))}
            </nav>

            <div style={{ marginTop: 'auto', paddingTop: '2rem', borderTop: '1px solid var(--border-color)' }}>
                <div className="nav-item">
                    <Shield size={20} />
                    <span>Documentation</span>
                </div>
            </div>
        </div>
    );
};

// --- WEB TERMINAL COMPONENT ---
const WebTerminal = ({ onStop }) => {
    const [lines, setLines] = useState([]);
    const [input, setInput] = useState('');
    const [isActive, setIsActive] = useState(true);
    const scrollRef = useRef();

    useEffect(() => {
        let interval;
        if (isActive) {
            interval = setInterval(async () => {
                try {
                    const res = await fetch('http://localhost:8000/api/terminal/output');
                    const data = await res.json();
                    if (data.success && data.output.length > 0) {
                        setLines(prev => [...prev, ...data.output]);
                    }
                    setIsActive(data.active);
                    if (!data.active) {
                        clearInterval(interval);
                    }
                } catch (e) {
                    console.error("Terminal poll error", e);
                }
            }, 500);
        }
        return () => clearInterval(interval);
    }, [isActive]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [lines]);

    const sendInput = async (e) => {
        if (e) e.preventDefault();

        try {
            await fetch('http://localhost:8000/api/terminal/input', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ input: input || "" })
            });
            if (input) {
                setLines(prev => [...prev, `> ${input}\n`]);
                setInput('');
            } else {
                setLines(prev => [...prev, `> [ENTER]\n`]);
            }
        } catch (e) {
            console.error("Terminal input error", e);
        }
    };

    return (
        <div style={{ background: '#0f172a', padding: '1rem', borderRadius: '0.75rem', border: '1px solid #1e293b', marginTop: '1rem', width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#94a3b8', fontSize: '0.8rem' }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: isActive ? '#22c55e' : '#ef4444' }} />
                    {isActive ? 'Processus Actif' : 'Processus Terminé'}
                </div>
                {!isActive && (
                    <button
                        onClick={onStop}
                        style={{ background: 'transparent', border: 'none', color: '#3b82f6', fontSize: '0.8rem', cursor: 'pointer', fontWeight: 600 }}
                    >
                        Fermer le Terminal
                    </button>
                )}
            </div>
            <div
                ref={scrollRef}
                style={{ height: '250px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '0.85rem', color: '#e2e8f0', background: '#020617', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '0.75rem', whiteSpace: 'pre-wrap', textAlign: 'left' }}
            >
                {lines.map((l, i) => <div key={i}>{l}</div>)}
                {lines.length === 0 && <div style={{ color: '#475569' }}>Lancement du processus...</div>}
            </div>
            {isActive && (
                <form onSubmit={sendInput} style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Répondre au terminal (ex: c, ou Entrée)..."
                        style={{ flex: 1, background: '#1e293b', border: '1px solid #334155', borderRadius: '0.4rem', padding: '0.4rem 0.75rem', color: 'white', fontSize: '0.85rem' }}
                    />
                    <button type="submit" className="btn btn-primary" style={{ padding: '0.4rem 1rem' }}>Envoyer</button>
                    <button type="button" onClick={() => sendInput()} className="btn btn-outline" style={{ padding: '0.4rem 1rem' }}>[Entrée]</button>
                </form>
            )}
        </div>
    );
};

const ActionCard = ({ icon: Icon, title, description, command, status, actionLabel = "Lancer", onRun }) => {
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [showTerminal, setShowTerminal] = useState(false);

    const handleRun = async () => {
        if (onRun) {
            setLoading(true);
            setResult(null);
            try {
                const res = await onRun();
                if (res.success) {
                    setShowTerminal(true);
                } else {
                    setResult({ success: false, message: res.message });
                    setLoading(false);
                }
            } catch (e) {
                setResult({ success: false, message: "Erreur de connexion au backend" });
                setLoading(false);
            }
        }
    };

    return (
        <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div className="card-icon">
                    <Icon size={24} />
                </div>
                {status && (
                    <span className="status-badge status-online">
                        <Activity size={12} />
                        {status}
                    </span>
                )}
            </div>
            <h3>{title}</h3>
            <p>{description}</p>
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
                    {loading ? <Activity className="animate-spin" size={16} /> : <Play size={16} fill="currentColor" />}
                    {loading ? "En cours..." : actionLabel}
                </button>
            </div>
            {showTerminal && (
                <WebTerminal onStop={() => {
                    setShowTerminal(false);
                    setLoading(false);
                    setResult(null);
                }} />
            )}

            {result && !showTerminal && (
                <div className={`command-box ${result.success ? 'success' : 'error'}`} style={{ marginTop: '1rem', borderColor: result.success ? '#10b981' : '#ef4444' }}>
                    <code style={{ whiteSpace: 'pre-wrap' }}>{result.message}</code>
                </div>
            )}
            {command && !result && !showTerminal && (
                <div className="command-box">
                    <code>{command}</code>
                    <Terminal size={14} style={{ opacity: 0.5 }} />
                </div>
            )}
        </div>
    );
};

const ConfigurableActionCard = ({ icon: Icon, title, description, config, setConfig, fields, commandTemplate, onRun }) => {
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [showTerminal, setShowTerminal] = useState(false);

    const handleRun = async () => {
        if (onRun) {
            setLoading(true);
            setResult(null);
            try {
                const res = await onRun();
                if (res.success) {
                    setShowTerminal(true);
                } else {
                    setResult({ success: false, message: res.message });
                    setLoading(false);
                }
            } catch (e) {
                setResult({ success: false, message: "Erreur de connexion au backend" });
                setLoading(false);
            }
        }
    };

    const handleChange = (fieldName, value) => {
        setConfig({ ...config, [fieldName]: value });
    };

    return (
        <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div className="card-icon">
                    <Icon size={24} />
                </div>
            </div>
            <h3>{title}</h3>
            <p>{description}</p>

            <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {fields.map((field, idx) => {
                    const isHalfWidth = field.halfWidth && idx < fields.length - 1 && fields[idx + 1]?.halfWidth;
                    const nextIsHalfWidth = idx > 0 && fields[idx - 1]?.halfWidth && field.halfWidth;

                    if (nextIsHalfWidth) return null; // Skip, already rendered in pair

                    if (isHalfWidth) {
                        return (
                            <div key={field.name} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                                <div>
                                    <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
                                        {field.label}
                                    </label>
                                    {field.type === 'number' ? (
                                        <input
                                            type="number"
                                            value={config[field.name]}
                                            onChange={(e) => handleChange(field.name, parseInt(e.target.value))}
                                            style={{ width: '100%', padding: '0.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '0.5rem', color: 'white' }}
                                        />
                                    ) : null}
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
                                        {fields[idx + 1].label}
                                    </label>
                                    {fields[idx + 1].type === 'number' ? (
                                        <input
                                            type="number"
                                            value={config[fields[idx + 1].name]}
                                            onChange={(e) => handleChange(fields[idx + 1].name, parseInt(e.target.value))}
                                            style={{ width: '100%', padding: '0.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '0.5rem', color: 'white' }}
                                        />
                                    ) : null}
                                </div>
                            </div>
                        );
                    }

                    return (
                        <div key={field.name}>
                            <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
                                {field.label}
                            </label>
                            {field.type === 'select' ? (
                                <select
                                    value={config[field.name]}
                                    onChange={(e) => handleChange(field.name, field.name === 'baudrate' || field.name.includes('_id') ? parseInt(e.target.value) : e.target.value)}
                                    style={{ width: '100%', padding: '0.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '0.5rem', color: 'white' }}
                                >
                                    {field.options.map(opt => (
                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                </select>
                            ) : field.type === 'text' ? (
                                <input
                                    type="text"
                                    value={config[field.name]}
                                    onChange={(e) => handleChange(field.name, e.target.value)}
                                    placeholder={field.placeholder || ''}
                                    style={{ width: '100%', padding: '0.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '0.5rem', color: 'white' }}
                                />
                            ) : null}
                        </div>
                    );
                })}
            </div>

            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '1rem' }}>
                <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
                    {loading ? <Activity className="animate-spin" size={16} /> : <Play size={16} fill="currentColor" />}
                    {loading ? "En cours..." : "Lancer"}
                </button>
            </div>

            {showTerminal && (
                <WebTerminal onStop={() => {
                    setShowTerminal(false);
                    setLoading(false);
                    setResult(null);
                }} />
            )}

            {result && !showTerminal && (
                <div className={`command-box ${result.success ? 'success' : 'error'}`} style={{ marginTop: '1rem', borderColor: result.success ? '#10b981' : '#ef4444' }}>
                    <code style={{ whiteSpace: 'pre-wrap' }}>{result.message}</code>
                </div>
            )}

            {commandTemplate && (
                <div className="command-box" style={{ marginTop: '0.5rem' }}>
                    <code>{commandTemplate}</code>
                    <Terminal size={14} style={{ opacity: 0.5 }} />
                </div>
            )}
        </div>
    );
};

const Dashboard = () => (
    <div className="main-content">
        <div className="header">
            <h1>Bienvenue sur LeRobot Portal</h1>
            <p>Interface centralisée pour la mise en œuvre de vos bras robotiques LeRobot.</p>
        </div>

        <div className="grid-layout">
            <ActionCard
                icon={Zap}
                title="Téléopération en Direct"
                description="Pilotez votre bras esclave (follower) à l'aide d'un bras maître (leader) en temps réel."
                command="python -m lerobot.teleoperate"
                status="Prêt"
            />
            <ActionCard
                icon={PlusCircle}
                title="Enregistrement de Dataset"
                description="Capturez des démonstrations pour entraîner vos modèles d'IA par imitation."
                command="python -m lerobot.record"
            />
            <ActionCard
                icon={Cpu}
                title="Évaluation de Politique"
                description="Lancez l'inférence asynchrone pour tester l'autonomie de votre robot."
                command="python -m lerobot.eval"
            />
        </div>
    </div>
);

const HardwareSetup = () => {
    const [findPortConfig, setFindPortConfig] = useState({
        bus_type: 'DynamixelMotorsBus'
    });

    const [calibrateConfig, setCalibrateConfig] = useState({
        device_type: 'so101_follower',
        port: '/dev/tty.usbmodem5A460830071',
        device_id: '',
        is_teleop: false
    });

    const [setupConfig, setSetupConfig] = useState({
        port: '/dev/tty.usbmodem123',
        start_id: 1,
        end_id: 6,
        baudrate: 1000000
    });

    const runCommand = async (endpoint, body = null) => {
        try {
            const options = { method: 'POST' };
            if (body) {
                options.headers = { 'Content-Type': 'application/json' };
                options.body = JSON.stringify(body);
            }
            const response = await fetch(`http://localhost:8000/api/${endpoint}`, options);
            if (!response.ok) throw new Error('Network response was not ok');
            return await response.json();
        } catch (error) {
            console.error("API Error:", error);
            return { success: false, message: "Backend non détecté (lancer python backend/app.py)" };
        }
    };

    return (
        <div className="main-content">
            <div className="header">
                <h1>Configuration Matérielle</h1>
                <p>Préparez vos bras robotiques (Koch, SO-101, etc.) pour l'opération.</p>
            </div>

            <div className="grid-layout">
                <ConfigurableActionCard
                    icon={Settings}
                    title="Identification des Ports"
                    description="Trouvez automatiquement les ports USB connectés à vos contrôleurs Dynamixel."
                    config={findPortConfig}
                    setConfig={setFindPortConfig}
                    onRun={() => runCommand('find-port', findPortConfig)}
                    fields={[
                        {
                            name: 'bus_type',
                            label: 'Type de bus',
                            type: 'select',
                            options: [
                                { value: 'DynamixelMotorsBus', label: 'Dynamixel Motors Bus' },
                                { value: 'FeetechMotorsBus', label: 'Feetech Motors Bus' },
                                { value: 'GenericMotorsBus', label: 'Generic Motors Bus' }
                            ]
                        }
                    ]}
                    commandTemplate={`lerobot-find-port`}
                />

                <ConfigurableActionCard
                    icon={Settings}
                    title="Calibration des Moteurs"
                    description="Alignez les positions des moteurs entre vos deux bras."
                    config={calibrateConfig}
                    setConfig={setCalibrateConfig}
                    onRun={() => runCommand('calibrate', calibrateConfig)}
                    fields={[
                        {
                            name: 'is_teleop',
                            label: 'Rôle du Bras',
                            type: 'select',
                            options: [
                                { value: false, label: 'Follower (Bras Esclave)' },
                                { value: true, label: 'Leader (Bras Maître)' }
                            ]
                        },
                        {
                            name: 'device_type',
                            label: 'Type de device',
                            type: 'select',
                            options: [
                                { value: 'so101_follower', label: 'SO-101 Follower' },
                                { value: 'so100_follower', label: 'SO-100 Follower' },
                                { value: 'so101_leader', label: 'SO-101 Leader' },
                                { value: 'so100_leader', label: 'SO-100 Leader' },
                                { value: 'koch_follower', label: 'Koch Follower' },
                                { value: 'koch_leader', label: 'Koch Leader' }
                            ]
                        },
                        {
                            name: 'port',
                            label: 'Port',
                            type: 'text',
                            placeholder: '/dev/tty.usbmodem...'
                        },
                        {
                            name: 'device_id',
                            label: 'ID (optionnel)',
                            type: 'text',
                            placeholder: 'ex: blue, red'
                        }
                    ]}
                    commandTemplate={`lerobot-calibrate --${calibrateConfig.is_teleop ? 'teleop' : 'robot'}.type=${calibrateConfig.device_type} --${calibrateConfig.is_teleop ? 'teleop' : 'robot'}.port=${calibrateConfig.port}${calibrateConfig.device_id ? ` --${calibrateConfig.is_teleop ? 'teleop' : 'robot'}.id=${calibrateConfig.device_id}` : ''}`}
                />

                <ConfigurableActionCard
                    icon={Settings}
                    title="Setup des Moteurs"
                    description="Initialisez les IDs et les baudrates de vos nouveaux moteurs."
                    config={setupConfig}
                    setConfig={setSetupConfig}
                    onRun={() => runCommand('setup-motors', setupConfig)}
                    fields={[
                        {
                            name: 'port',
                            label: 'Port',
                            type: 'text',
                            placeholder: '/dev/tty.usbmodem123'
                        },
                        {
                            name: 'start_id',
                            label: 'Start ID',
                            type: 'number',
                            halfWidth: true
                        },
                        {
                            name: 'end_id',
                            label: 'End ID',
                            type: 'number',
                            halfWidth: true
                        },
                        {
                            name: 'baudrate',
                            label: 'Baudrate',
                            type: 'select',
                            options: [
                                { value: 57600, label: '57600' },
                                { value: 115200, label: '115200' },
                                { value: 1000000, label: '1000000' },
                                { value: 2000000, label: '2000000' }
                            ]
                        }
                    ]}
                    commandTemplate={`lerobot-setup-motors --port=${setupConfig.port} --start-id=${setupConfig.start_id} --end-id=${setupConfig.end_id} --baudrate=${setupConfig.baudrate}`}
                />
            </div>
        </div>
    );
};

const RobotControl = (props) => {
    // Simplified: Just use the props passed from App
    const { connected, setConnected, robotConfig, setRobotConfig, motors, setMotors, lastError, setLastError, updateMotor } = props;
    const [connecting, setConnecting] = useState(false);

    // Dynamic resolution based on robot type
    const maxResolution = robotConfig.robot_type.includes('so10') ? 4095 : 1023;

    const handleConnect = async () => {
        setConnecting(true);
        setLastError(null);
        try {
            const response = await fetch('http://localhost:8000/api/robot/connect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(robotConfig)
            });
            const data = await response.json();
            if (data.success) {
                setConnected(true);
            } else {
                setLastError(data.message);
            }
        } catch (e) {
            setLastError("Backend non détecté");
        } finally {
            setConnecting(false);
        }
    };

    const handleDisconnect = async () => {
        try {
            await fetch('http://localhost:8000/api/robot/disconnect', { method: 'POST' });
            setConnected(false);
        } catch (e) {
            console.error("Disconnect error", e);
        }
    };

    return (
        <div key="robot-control-card" className="card" style={{ gridColumn: 'span 2' }}>
            <div key="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div key="card-title-host" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div className="card-icon" key="icon-container">
                        <Bot size={24} />
                    </div>
                    <div key="title-text-container">
                        <h3 style={{ margin: 0 }}>Contrôle du Robot Suiveur (SO-101)</h3>
                        <p style={{ margin: 0, fontSize: '0.85rem' }}>Pilotez les moteurs individuellement en temps réel.</p>
                    </div>
                </div>
                <div key="card-controls-host" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div key="status-badge-container" className={`status-badge ${connected ? 'status-online' : 'status-offline'}`}>
                        <Activity size={12} key="badge-icon" />
                        <span key="badge-text">{connected ? "Connecté" : "Hors ligne"}</span>
                    </div>

                    <button
                        key="main-connection-btn"
                        className={`btn ${connected ? 'btn-outline' : 'btn-primary'}`}
                        onClick={connected ? handleDisconnect : handleConnect}
                        disabled={connecting}
                        style={connected ? { borderColor: '#ef4444', color: '#ef4444' } : { minWidth: '120px' }}
                    >
                        <span key="btn-icon-wrapper" style={{ display: 'inline-flex', alignItems: 'center', marginRight: '0.5rem' }}>
                            {connecting ? <Activity key="spin-icon" className="animate-spin" size={16} /> :
                                connected ? <Zap key="zap-icon" size={16} /> :
                                    <Play key="play-icon" size={16} fill="currentColor" />}
                        </span>
                        <span key="btn-text-wrapper">
                            {connecting ? "En cours" : connected ? "Déconnecter" : "Connecter"}
                        </span>
                    </button>
                </div>
            </div>

            <div key="configuration-slot">
                {!connected && (
                    <div key="config-panel" style={{ marginBottom: '2rem', display: 'flex', gap: '1rem', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '0.75rem', border: '1px solid var(--border-color)' }}>
                        <div key="config-type" style={{ flex: 1 }}>
                            <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Type de Robot</label>
                            <select
                                value={robotConfig.robot_type}
                                onChange={(e) => setRobotConfig({ ...robotConfig, robot_type: e.target.value })}
                                style={{ width: '100%', padding: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '0.5rem', color: 'white' }}
                            >
                                <option value="so101_follower">SO-101 Follower</option>
                                <option value="so100_follower">SO-100 Follower</option>
                                <option value="koch_follower">Koch Follower</option>
                            </select>
                        </div>
                        <div key="config-port" style={{ flex: 1 }}>
                            <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Port Série</label>
                            <input
                                type="text"
                                value={robotConfig.port}
                                onChange={(e) => setRobotConfig({ ...robotConfig, port: e.target.value })}
                                placeholder="/dev/tty.usb..."
                                style={{ width: '100%', padding: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '0.5rem', color: 'white' }}
                            />
                        </div>
                    </div>
                )}
            </div>

            <div key="message-slot">
                {lastError && (
                    <div key="error-alert" style={{ marginBottom: '1.5rem', padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '0.75rem', border: '1px solid rgba(239, 68, 68, 0.2)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <Activity size={16} />
                        <span style={{ fontSize: '0.9rem' }}>{lastError}</span>
                    </div>
                )}
            </div>

            <div key="motors-grid-container" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '2rem' }}>
                {Object.keys(motors).map(id => (
                    <div key={`motor-card-${id}`} style={{ background: 'var(--bg-secondary)', padding: '1.25rem', borderRadius: '1rem', border: '1px solid var(--border-color)' }}>
                        <div key={`motor-header-${id}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Moteur {id}</span>
                            <span style={{ fontFamily: 'monospace', background: 'var(--bg-primary)', padding: '0.25rem 0.5rem', borderRadius: '0.25rem', fontSize: '0.85rem' }}>{motors[id]}</span>
                        </div>
                        <input
                            key={`motor-input-${id}`}
                            type="range"
                            min="0"
                            max={maxResolution}
                            value={motors[id]}
                            onChange={(e) => updateMotor(id, parseInt(e.target.value))}
                            style={{ width: '100%', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                        />
                    </div>
                ))}
            </div>

            <div key="footer-actions" style={{ marginTop: '2rem', display: 'flex', gap: '1rem' }}>
                <button
                    key="reset-btn"
                    className="btn btn-outline"
                    onClick={() => {
                        const reset = { "1": 2048, "2": 2048, "3": 2048, "4": 2048, "5": 2048, "6": 2048 };
                        setMotors(reset);
                        if (connected) {
                            fetch('http://localhost:8000/api/robot/command', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ motors: reset })
                            });
                        }
                    }}
                    disabled={!connected}
                >
                    Réinitialiser Positions (Home)
                </button>
            </div>
        </div>
    );
};

const ControlPage = (props) => (
    <div className="main-content">
        <div className="header">
            <h1>Contrôle & Inférence</h1>
            <p>Pilotez votre robot et gérez l'inférence en temps réel.</p>
        </div>

        <div className="grid-layout">
            <RobotControl {...props} />

            <ActionCard
                icon={Zap}
                title="Inférence Asynchrone"
                description="Utilisez AsyncInfer pour découpler la prédiction de l'exécution et réduire la latence."
                command="python -m lerobot.scripts.eval --async-inference 1"
                status="Prêt"
            />
            <ActionCard
                icon={Zap}
                title="Mode Miroir (Teleop)"
                description="Démarrez la téléopération complète entre le Leader et le Follower."
                command="lerobot-teleoperate --robot.type=so100_follower --teleop.type=so100_leader"
                actionLabel="Démarrer Miroir"
            />
        </div>
    </div>
);

const AILabPage = () => (
    <div className="main-content">
        <div className="header">
            <h1>AI Lab & Datasets</h1>
            <p>Entraînez vos politiques et gérez vos données sur le Hugging Face Hub.</p>
        </div>

        <div className="grid-layout">
            <ActionCard
                icon={Activity}
                title="Entraînement de Politique"
                description="Lancez l'apprentissage par imitation (ACT, Diffusion, TDMPC) sur vos données."
                command="python -m lerobot.scripts.train policy=act"
                actionLabel="Entraîner"
            />
            <ActionCard
                icon={Database}
                title="Gestion de Datasets"
                description="Visualisez et éditez vos jeux de données localement ou sur le cloud."
                command="lerobot-edit-dataset --repo-id username/robot-task"
                actionLabel="Gérer"
            />
            <ActionCard
                icon={Zap}
                title="Optimisation ROI"
                description="Recadrez vos vidéos pour isoler les zones d'intérêt avant l'entraînement."
                command="python lerobot/scripts/crop_dataset_roi.py"
            />
        </div>
    </div>
);

const App = () => {
    const [activeTab, setActiveTab] = useState('dashboard');

    // --- LIFTED ROBOT STATE ---
    const [connected, setConnected] = useState(false);
    const [robotConfig, setRobotConfig] = useState({
        robot_type: 'so101_follower',
        port: '/dev/tty.usbmodem5A460830071'
    });
    const [motors, setMotors] = useState({
        "1": 2048, "2": 2048, "3": 2048, "4": 2048, "5": 2048, "6": 2048
    });
    const [lastError, setLastError] = useState(null);

    const updateMotor = async (id, value) => {
        const newMotors = { ...motors, [id]: value };
        setMotors(newMotors);

        if (connected) {
            try {
                await fetch('http://localhost:8000/api/robot/command', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ motors: newMotors })
                });
            } catch (e) {
                console.error("Command error", e);
            }
        }
    };

    // State polling (centralized)
    useEffect(() => {
        let interval;
        if (connected) {
            interval = setInterval(async () => {
                try {
                    const response = await fetch('http://localhost:8000/api/robot/state');
                    const data = await response.json();
                    if (data.success && data.state) {
                        setMotors(prev => ({ ...prev, ...data.state }));
                    }
                } catch (e) {
                    console.error("Polling error", e);
                }
            }, 500);
        }
        return () => clearInterval(interval);
    }, [connected]);

    const robotStateProps = {
        connected, setConnected,
        robotConfig, setRobotConfig,
        motors, setMotors,
        lastError, setLastError,
        updateMotor
    };

    return (
        <div className="portal-container">
            <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

            {activeTab === 'dashboard' && <Dashboard />}
            {activeTab === 'visualizer' && (
                <Robot3DViewer
                    connected={connected}
                    physicalMotors={motors}
                    onManualMove={(motorCmd) => {
                        // Batch update all motors from 3D movements
                        setMotors(prev => ({ ...prev, ...motorCmd }));
                        if (connected) {
                            fetch('http://localhost:8000/api/robot/command', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ motors: motorCmd })
                            });
                        }
                    }}
                />
            )}
            {activeTab === 'hardware' && <HardwareSetup />}
            {activeTab === 'control' && <ControlPage {...robotStateProps} />}
            {activeTab === 'lab' && <AILabPage />}
        </div>
    );
};

export default App;
