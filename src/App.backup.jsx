import React, { useState, useRef, Suspense, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Grid, Environment, ContactShadows, PerspectiveCamera, Float, Text, Line } from '@react-three/drei';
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
    MousePointer2
} from 'lucide-react';
import './index.css';

// --- 3D COMPONENTS ---

// Animated Data Flow Line
const DataFlow = ({ start, end, active, speed = 1, color = "#3b82f6" }) => {
    const lineRef = useRef();
    const [points] = useState(() => {
        const p = [];
        for (let i = 0; i <= 20; i++) {
            const t = i / 20;
            const x = THREE.MathUtils.lerp(start[0], end[0], t);
            const y = THREE.MathUtils.lerp(start[1], end[1], t) + Math.sin(t * Math.PI) * 0.5;
            const z = THREE.MathUtils.lerp(start[2], end[2], t);
            p.push(new THREE.Vector3(x, y, z));
        }
        return p;
    });

    useFrame((state) => {
        if (active && lineRef.current) {
            lineRef.current.material.dashOffset -= 0.01 * speed;
        }
    });

    return (
        <Line
            ref={lineRef}
            points={points}
            color={color}
            lineWidth={2}
            dashed
            dashSize={0.2}
            gapSize={0.1}
            transparent
            opacity={active ? 0.8 : 0.1}
        />
    );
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
        <Text
            position={[0, 1, 0]}
            fontSize={0.15}
            color="white"
            anchorX="center"
            anchorY="middle"
        >
            LeRobot PC
        </Text>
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
            {/* Label */}
            <Text
                position={[0, 4.5, 0]}
                fontSize={0.2}
                color="white"
                anchorX="center"
            >
                {label}
            </Text>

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

const Robot3DViewer = () => {
    const [controlMode, setControlMode] = useState('mirror'); // 'mirror' or 'manual'
    const [leaderJoints, setLeaderJoints] = useState({
        pan: 0, lift: 45, elbow: -90, wrist_flex: 45, wrist_roll: 0, gripper: 50,
    });
    const [followerJointsManual, setFollowerJointsManual] = useState({
        pan: 0, lift: 45, elbow: -90, wrist_flex: 45, wrist_roll: 0, gripper: 50,
    });

    const followerJoints = controlMode === 'mirror' ? leaderJoints : followerJointsManual;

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
                    <PerspectiveCamera makeDefault position={[0, 8, 12]} fov={45} />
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

                        <ContactShadows position={[0, 0, 0]} opacity={0.4} scale={20} blur={2.5} far={4} />
                        <Grid infiniteGrid fadeDistance={30} sectionColor="#3b82f6" cellColor="#1a1a2e" />
                        <Environment preset="city" />
                    </Suspense>
                </Canvas>

                <div className="controls-overlay" style={{ top: '1.5rem', left: '1.5rem', right: 'auto' }}>
                    <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Activity size={18} className="text-primary" /> Contrôle Leader
                    </h3>
                    {Object.keys(leaderJoints).map(joint => (
                        <div className="control-group" key={joint}>
                            <label>{joint.replace('_', ' ')} <span>{leaderJoints[joint]}{joint === 'gripper' ? '%' : '°'}</span></label>
                            <input
                                type="range" min={joint === 'gripper' ? "0" : "-180"} max={joint === 'gripper' ? "100" : "180"}
                                value={leaderJoints[joint]}
                                onChange={(e) => setLeaderJoints({ ...leaderJoints, [joint]: parseInt(e.target.value) })}
                                className="slider-input"
                            />
                        </div>
                    ))}
                </div>

                <div className="controls-overlay">
                    <h3 style={{ marginBottom: '1rem' }}>Mode de Fonctionnement</h3>
                    <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                        <button
                            className={`btn ${controlMode === 'mirror' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setControlMode('mirror')}
                            style={{ flex: 1, fontSize: '0.8rem' }}
                        >
                            <LinkIcon size={14} style={{ marginRight: '0.4rem' }} /> Miroir
                        </button>
                        <button
                            className={`btn ${controlMode === 'manual' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setControlMode('manual')}
                            style={{ flex: 1, fontSize: '0.8rem' }}
                        >
                            <MousePointer2 size={14} style={{ marginRight: '0.4rem' }} /> Manuel
                        </button>
                    </div>

                    {controlMode === 'manual' && (
                        <>
                            <h3 style={{ marginBottom: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>Contrôle Follower</h3>
                            {Object.keys(followerJointsManual).map(joint => (
                                <div className="control-group" key={joint}>
                                    <label>{joint.replace('_', ' ')} <span>{followerJointsManual[joint]}{joint === 'gripper' ? '%' : '°'}</span></label>
                                    <input
                                        type="range" min={joint === 'gripper' ? "0" : "-180"} max={joint === 'gripper' ? "100" : "180"}
                                        value={followerJointsManual[joint]}
                                        onChange={(e) => setFollowerJointsManual({ ...followerJointsManual, [joint]: parseInt(e.target.value) })}
                                        className="slider-input"
                                    />
                                </div>
                            ))}
                        </>
                    )}

                    <button className="btn btn-secondary" onClick={handleReset} style={{ marginTop: '0.5rem', width: '100%' }}>
                        Réinitialiser Tout
                    </button>
                </div>

                <div className="visualizer-info">
                    <div className="info-dot" style={{ background: controlMode === 'mirror' ? '#f9d71c' : '#3b82f6' }}></div>
                    {controlMode === 'mirror' ? 'Chaîne de Télé opération Activer : Leader -> Follower' : 'Contrôle Manuel Indépendant'}
                </div>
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

const ActionCard = ({ icon: Icon, title, description, command, status, actionLabel = "Lancer" }) => (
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
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <button className="btn btn-primary">
                <Play size={16} fill="currentColor" />
                {actionLabel}
            </button>
        </div>
        {command && (
            <div className="command-box">
                <code>{command}</code>
                <Terminal size={14} style={{ opacity: 0.5 }} />
            </div>
        )}
    </div>
);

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

const HardwareSetup = () => (
    <div className="main-content">
        <div className="header">
            <h1>Configuration Matérielle</h1>
            <p>Préparez vos bras robotiques (Koch, SO-101, etc.) pour l'opération.</p>
        </div>

        <div className="grid-layout">
            <ActionCard
                icon={Settings}
                title="Identification des Ports"
                description="Trouvez automatiquement les ports USB connectés à vos contrôleurs Dynamixel."
                command="lerobot-find-port"
                actionLabel="Rechercher"
            />
            <ActionCard
                icon={Settings}
                title="Calibration des Moteurs"
                description="Alignez les positions des moteurs entre vos deux bras."
                command="lerobot-calibrate"
                actionLabel="Calibrer"
            />
            <ActionCard
                icon={Settings}
                title="Setup des Moteurs"
                description="Initialisez les IDs et les baudrates de vos nouveaux moteurs."
                command="lerobot-setup-motors"
                actionLabel="Configurer"
            />
        </div>
    </div>
);

const ControlPage = () => (
    <div className="main-content">
        <div className="header">
            <h1>Contrôle & Inférence</h1>
            <p>Outils d'exécution avancés pour vos modèles d'IA.</p>
        </div>

        <div className="grid-layout">
            <ActionCard
                icon={Zap}
                title="Inférence Asynchrone"
                description="Utilisez AsyncInfer pour découpler la prédiction de l'exécution et réduire la latence."
                command="python -m lerobot.scripts.eval --async-inference 1"
                status="Optimisé"
            />
            <ActionCard
                icon={Terminal}
                title="Visualisation Rerun"
                description="Affichez les flux vidéo et les états du robot en temps réel pendant l'opération."
                command="lerobot-dataset-viz --repo-id your-dataset"
                actionLabel="Visualiser"
            />
            <ActionCard
                icon={Bot}
                title="Pont ROS 2 (Rosetta)"
                description="Faites l'interface entre vos nœuds ROS 2 et la pile LeRobot."
                command="ros2 launch lerobot_bridge bridge.launch.py"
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

    return (
        <div className="portal-container">
            <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

            {activeTab === 'dashboard' && <Dashboard />}
            {activeTab === 'visualizer' && <Robot3DViewer />}
            {activeTab === 'hardware' && <HardwareSetup />}
            {activeTab === 'control' && <ControlPage />}
            {activeTab === 'lab' && <AILabPage />}
        </div>
    );
};

export default App;
