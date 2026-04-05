const { spawn } = require('child_process');
const path = require('path');

console.log('🚀 Starting Rent-Sure Application...\n');

// Start the Backend Server
const backend = spawn('node', ['index.js'], { 
  cwd: path.join(__dirname, 'backend'), 
  shell: true, 
  stdio: 'inherit' 
});

// Start the Frontend React Development Server
const frontend = spawn('npm', ['run', 'dev'], { 
  cwd: path.join(__dirname, 'frontend'), 
  shell: true, 
  stdio: 'inherit' 
});

// Start the FastAPI ML Service
const mlService = spawn('cmd', ['/c', '.\\venv\\Scripts\\Activate.ps1 && uvicorn main:app --port 8000'], { 
  cwd: path.join(__dirname, 'ml-service'), 
  shell: true, 
  stdio: 'inherit' 
});

backend.on('error', (err) => console.error('❌ Failed to start backend:', err));
frontend.on('error', (err) => console.error('❌ Failed to start frontend:', err));
mlService.on('error', (err) => console.error('❌ Failed to start ML service:', err));

// Graceful shutdown
const handleExit = () => {
  console.log('\n🛑 Shutting down servers...');
  backend.kill('SIGINT');
  frontend.kill('SIGINT');
  mlService.kill('SIGINT');
  process.exit();
};

process.on('SIGINT', handleExit);
process.on('SIGTERM', handleExit);
