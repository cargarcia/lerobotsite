import subprocess
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import sys
import os
import threading
import queue
import time
import io
from typing import Optional

app = FastAPI()

# Allow CORS for frontend dev server
origins = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5176",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class CommandResponse(BaseModel):
    success: bool
    message: str
    output: str

class CalibrateRequest(BaseModel):
    device_type: str  # e.g., "so100_leader", "koch_follower"
    port: str  # e.g., "/dev/tty.usbmodem123"
    device_id: str | None = None  # Optional, e.g., "blue", "red"
    is_teleop: bool = True  # True for teleop, False for robot

class SetupMotorsRequest(BaseModel):
    port: str
    start_id: int = 1
    end_id: int = 6
    baudrate: int = 1000000

class FindPortRequest(BaseModel):
    bus_type: str = "DynamixelMotorsBus"  # Default bus type

class RobotConnectRequest(BaseModel):
    robot_type: str = "so100_follower"
    port: str = "/dev/tty.usbmodem123"

class RobotCommandRequest(BaseModel):
    motors: dict[str, float]  # e.g., {"1": 512, "2": 512}

class RobotManager:
    def __init__(self):
        self.robot = None
        self.config = None
        self.is_connected = False
        self.motor_map = {}
        self.mock_state = {"1": 512, "2": 512, "3": 512, "4": 512, "5": 512, "6": 512}

    def connect(self, robot_type: str, port: str):
        try:
            from lerobot.robots.utils import make_robot_from_config
            
            # Select the correct config class and motor map based on robot_type
            if "so101" in robot_type:
                from lerobot.robots.so101_follower.config_so101_follower import SO101FollowerConfig
                self.config = SO101FollowerConfig(port=port)
                self.motor_map = {
                    "1": "shoulder_pan", "2": "shoulder_lift", "3": "elbow_flex",
                    "4": "wrist_flex", "5": "wrist_roll", "6": "gripper"
                }
            elif "so100" in robot_type:
                from lerobot.robots.so100_follower.config_so100_follower import SO100FollowerConfig
                self.config = SO100FollowerConfig(port=port)
                self.motor_map = {
                    "1": "shoulder_pan", "2": "shoulder_lift", "3": "elbow_flex",
                    "4": "wrist_flex", "5": "wrist_roll", "6": "gripper"
                }
            elif "koch" in robot_type:
                from lerobot.robots.koch_follower.config_koch_follower import KochFollowerConfig
                self.config = KochFollowerConfig(port=port)
                self.motor_map = {
                    "1": "shoulder_pan", "2": "shoulder_lift", "3": "elbow_flex",
                    "4": "wrist_flex", "5": "wrist_roll", "6": "gripper"
                }
            else:
                return False, f"Unsupported robot type: {robot_type}"
            
            # Attempt real hardware connection
            self.robot = make_robot_from_config(self.config)
            
            # Disable interactive calibration to avoid blocking the API thread
            self.robot.connect(calibrate=False)
            self.is_connected = True
            return True, "Robot physique connecté avec succès"
            
        except ImportError as e:
            print(f"lerobot library error: {e}")
            return False, f"Erreur bibliothèque lerobot : {str(e)}"
        except Exception as e:
            print(f"Hardware connection error: {e}")
            self.robot = None
            self.is_connected = False
            return False, f"Erreur de connexion matérielle sur {port} : {str(e)}"

    def disconnect(self):
        if self.robot:
            try:
                self.robot.disconnect()
            except:
                pass
        self.robot = None
        self.is_connected = False
        return True, "Robot disconnected"

    def send_command(self, motors: dict[str, float]):
        if not self.is_connected:
            return False, "Robot not connected"
        
        if self.robot:
            try:
                # Map frontend IDs to joint names
                mapped_motors = {}
                for motor_id, value in motors.items():
                    joint_name = self.motor_map.get(str(motor_id))
                    if joint_name:
                        mapped_motors[joint_name] = int(value)
                    else:
                        # Fallback to direct ID if not mapped
                        mapped_motors[str(motor_id)] = int(value)
                
                print(f"Sending raw to bus: {mapped_motors}")
                # Directly use the bus to bypass calibration requirement
                self.robot.bus.sync_write("Goal_Position", mapped_motors, normalize=False)
                return True, "Command sent to hardware (raw)"
            except Exception as e:
                import traceback
                traceback.print_exc()
                print(f"Error sending command: {str(e)}")
                return False, f"Error sending command: {str(e)}"
        else:
            # Mock mode
            self.mock_state.update(motors)
            return True, "Mock command received"

    def get_state(self):
        if not self.is_connected:
            return None
        
        if self.robot:
            try:
                # Use raw read to bypass calibration
                pos = self.robot.bus.sync_read("Present_Position", normalize=False)
                # Map joint names back to IDs for the frontend if possible
                rev_map = {v: k for k, v in self.motor_map.items()}
                result = {}
                for joint, val in pos.items():
                    motor_id = rev_map.get(joint, joint)
                    result[motor_id] = val
                return result
            except Exception as e:
                return {"error": str(e)}
        else:
            return self.mock_state

class TerminalManager:
    def __init__(self):
        self.process: Optional[subprocess.Popen] = None
        self.output_queue = queue.Queue()
        self.thread = None
        self.active = False

    def _read_output(self):
        while self.active and self.process and self.process.stdout:
            line = self.process.stdout.readline()
            if line:
                self.output_queue.put(line)
            elif self.process.poll() is not None:
                break
        self.active = False

    def start(self, command: str):
        if self.process and self.process.poll() is None:
            return False, "Un processus est déjà en cours"
        
        try:
            # Use shell=True for complex commands, but be careful with input
            # Redirecting stderr to stdout to capture everything
            self.process = subprocess.Popen(
                command,
                shell=True,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1, # Line buffered
                universal_newlines=True
            )
            self.active = True
            self.output_queue = queue.Queue()
            self.thread = threading.Thread(target=self._read_output, daemon=True)
            self.thread.start()
            return True, "Processus démarré"
        except Exception as e:
            return False, str(e)

    def stop(self):
        if self.process:
            self.process.terminate()
            self.active = False
            return True, "Processus arrêté"
        return False, "Aucun processus en cours"

    def get_output(self):
        lines = []
        while not self.output_queue.empty():
            try:
                lines.append(self.output_queue.get_nowait())
            except queue.Empty:
                break
        return lines

    def send_input(self, text: str):
        if self.process and self.process.stdin:
            try:
                self.process.stdin.write(text + "\n")
                self.process.stdin.flush()
                return True, "Entrée envoyée"
            except Exception as e:
                return False, str(e)
        return False, "Processus non actif"

robot_manager = RobotManager()
terminal_manager = TerminalManager()

def run_command(command: str) -> CommandResponse:
    """Executes a shell command and returns the output."""
    try:
        # Check if command exists (mocking specific lerobot commands if not found for demo)
        # For security and stability in this environment, we might mock if tools aren't installed.
        # But we will try to run them.
        
        # Security: In a real app, strict validation is needed. 
        # Here we only allow specific hardcoded commands via endpoints.
        
        result = subprocess.run(
            command, 
            shell=True, 
            stdout=subprocess.PIPE, 
            stderr=subprocess.PIPE, 
            text=True
        )
        
        if result.returncode == 0:
            return CommandResponse(success=True, message="Command executed successfully", output=result.stdout)
        else:
            return CommandResponse(success=False, message="Command failed", output=result.stderr)
            
    except Exception as e:
        return CommandResponse(success=False, message=f"Execution error: {str(e)}", output="")

@app.get("/")
def read_root():
    return {"status": "LeRobot Backend Online"}

@app.post("/api/find-port")
def find_port(config: FindPortRequest | None = None):
    from shutil import which
    
    # Check if lerobot-find-port exists
    if which("lerobot-find-port") is None:
        # Fallback mock for UI demonstration purposes
        bus_info = f" ({config.bus_type})" if config and config.bus_type else " (DynamixelMotorsBus)"
        return CommandResponse(
            success=True, 
            message="Mock: Port Found", 
            output=f"/dev/tty.usbmodem5A460830071{bus_info}\n\nNote: This is a mock response. Install lerobot tools for real detection."
        )
    
    # Note: lerobot-find-port is interactive and requires user input
    # For now, we'll just run it as-is
    command = "lerobot-find-port"
    success, message = terminal_manager.start(command)
    return {"success": success, "message": message}

@app.post("/api/calibrate")
def calibrate(config: CalibrateRequest):
    from shutil import which
    
    # Check if lerobot-calibrate exists
    if which("lerobot-calibrate") is None:
        return CommandResponse(
            success=True, 
            message="Mock: Calibration Complete", 
            output=f"Mock calibration for {config.device_type} on {config.port}\nCalibration successful. Offsets saved."
        )
    
    # Build command with proper arguments
    device_prefix = "teleop" if config.is_teleop else "robot"
    command = f"lerobot-calibrate --{device_prefix}.type={config.device_type} --{device_prefix}.port={config.port}"
    
    if config.device_id:
        command += f" --{device_prefix}.id={config.device_id}"
    
    success, message = terminal_manager.start(command)
    return {"success": success, "message": message}

@app.post("/api/setup-motors")
def setup_motors(config: SetupMotorsRequest):
    from shutil import which
    
    # Check if lerobot-setup-motors exists
    if which("lerobot-setup-motors") is None:
        return CommandResponse(
            success=True, 
            message="Mock: Motor Setup Complete", 
            output=f"Mock setup for motors on {config.port}\nMotors {config.start_id}-{config.end_id} configured at {config.baudrate} bps."
        )
    
    # Build command with proper arguments
    command = f"lerobot-setup-motors --port={config.port} --start-id={config.start_id} --end-id={config.end_id} --baudrate={config.baudrate}"
    
    success, message = terminal_manager.start(command)
    return {"success": success, "message": message}

class TerminalStartRequest(BaseModel):
    command: str

class TerminalInputRequest(BaseModel):
    input: str

@app.post("/api/terminal/start")
def terminal_start(req: TerminalStartRequest):
    success, message = terminal_manager.start(req.command)
    if not success:
        raise HTTPException(status_code=400, detail=message)
    return {"success": True, "message": message}

@app.get("/api/terminal/output")
def terminal_output():
    lines = terminal_manager.get_output()
    return {"success": True, "output": lines, "active": terminal_manager.active}

@app.post("/api/terminal/input")
def terminal_input(req: TerminalInputRequest):
    success, message = terminal_manager.send_input(req.input)
    if not success:
        raise HTTPException(status_code=400, detail=message)
    return {"success": True, "message": message}

@app.post("/api/terminal/stop")
def terminal_stop():
    success, message = terminal_manager.stop()
    return {"success": success, "message": message}

@app.post("/api/robot/connect")
def robot_connect(req: RobotConnectRequest):
    success, message = robot_manager.connect(req.robot_type, req.port)
    if not success:
        raise HTTPException(status_code=400, detail=message)
    return {"success": success, "message": message}

@app.post("/api/robot/disconnect")
def robot_disconnect():
    success, message = robot_manager.disconnect()
    return {"success": success, "message": message}

@app.post("/api/robot/command")
def robot_command(req: RobotCommandRequest):
    success, message = robot_manager.send_command(req.motors)
    if not success:
        raise HTTPException(status_code=400, detail=message)
    return {"success": success, "message": message}

@app.get("/api/robot/state")
def robot_state():
    state = robot_manager.get_state()
    if state is None:
        raise HTTPException(status_code=400, detail="Robot not connected")
    return {"success": True, "state": state}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
