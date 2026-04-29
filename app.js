// Constants and Configurations
const CANVAS_ID = 'city-map';
const UPDATE_INTERVAL = 1000; // Bin fill update rate
const CRITICAL_THRESHOLD = 75; // % full before needing collection
const NUM_BINS = 15;

// State Variables
let canvas, ctx;
let width, height;
let animationFrameId;
let simIntervalId;

let bins = [];
let truck = null;
let isDispatching = false;
let currentPath = [];
let targetNodeIndex = 0;

// DOM Elements
const criticalBinsEl = document.getElementById('critical-bins');
const btnDispatch = document.getElementById('btn-dispatch');
const btnReset = document.getElementById('btn-reset');
const systemLogs = document.getElementById('system-logs');
const statusDot = document.getElementById('system-status');
const statusText = document.getElementById('status-text');

const staticDistEl = document.getElementById('static-dist');
const aiDistEl = document.getElementById('ai-dist');
const fuelSavedEl = document.getElementById('fuel-saved');

// Utility: Logging
function logEvent(msg, type = 'info') {
    const li = document.createElement('li');
    li.innerText = `[${new Date().toLocaleTimeString()}] ${msg}`;
    if (type === 'warn') li.className = 'log-warn';
    if (type === 'success') li.className = 'log-success';
    
    systemLogs.appendChild(li);
    systemLogs.scrollTop = systemLogs.scrollHeight;
}

// Utility: Distance between two points
function getDistance(p1, p2) {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.sqrt(dx*dx + dy*dy);
}

// Initialize the Map
function initMap() {
    canvas = document.getElementById(CANVAS_ID);
    ctx = canvas.getContext('2d');
    
    // Set size to match container
    const parent = canvas.parentElement;
    width = parent.clientWidth;
    height = parent.clientHeight;
    canvas.width = width;
    canvas.height = height;

    // Reset State
    isDispatching = false;
    currentPath = [];
    statusDot.className = 'dot';
    statusText.innerText = 'System Monitoring Bins...';
    btnDispatch.disabled = false;
    
    // Reset Metrics
    staticDistEl.innerText = "0 km";
    aiDistEl.innerText = "0 km";
    fuelSavedEl.innerText = "0%";

    generateBins();
    generateTruck();
    
    if (simIntervalId) clearInterval(simIntervalId);
    simIntervalId = setInterval(simulateBinFill, UPDATE_INTERVAL);
    
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    render();
    
    logEvent("Map system initialized.", "info");
}

function generateBins() {
    bins = [];
    const margin = 50;
    for (let i = 0; i < NUM_BINS; i++) {
        bins.push({
            id: i + 1,
            x: margin + Math.random() * (width - 2 * margin),
            y: margin + Math.random() * (height - 2 * margin),
            fillLevel: Math.random() * 50 // Start between 0-50%
        });
    }
}

function generateTruck() {
    truck = {
        x: width / 2,
        y: height / 2,
        speed: 3
    };
}

// Simulation Logic
function simulateBinFill() {
    if (isDispatching) return; // Pause fill during collection

    let criticalCount = 0;
    
    bins.forEach(bin => {
        // Randomly increase fill level
        if (bin.fillLevel < 100) {
            bin.fillLevel += Math.random() * 5;
            if (bin.fillLevel > 100) bin.fillLevel = 100;
        }
        
        if (bin.fillLevel >= CRITICAL_THRESHOLD) {
            criticalCount++;
        }
    });

    criticalBinsEl.innerText = criticalCount;
    
    if (criticalCount >= 5 && !isDispatching) {
        logEvent(`Warning: ${criticalCount} bins have reached critical capacity.`, "warn");
    }
}

// Pathfinding AI (Nearest Neighbor)
function calculateDynamicRoute() {
    const targetBins = bins.filter(b => b.fillLevel >= CRITICAL_THRESHOLD);
    
    if (targetBins.length === 0) {
        logEvent("No bins currently need collection.", "success");
        return;
    }

    logEvent(`Routing started. Target: ${targetBins.length} bins.`, "info");
    
    isDispatching = true;
    btnDispatch.disabled = true;
    statusDot.className = 'dot routing';
    statusText.innerText = 'Truck Dispatched - Following Optimized Route';

    // Calculate Static Distance (visiting ALL bins blindly in order)
    let staticDist = 0;
    let currStatic = truck;
    bins.forEach(b => {
        staticDist += getDistance(currStatic, b);
        currStatic = b;
    });
    
    // Calculate AI Dynamic Distance (Nearest Neighbor on target bins)
    let aiDist = 0;
    let unvisited = [...targetBins];
    currentPath = [];
    let currentPos = {x: truck.x, y: truck.y};

    while (unvisited.length > 0) {
        // Find nearest
        let nearestIdx = 0;
        let minDist = getDistance(currentPos, unvisited[0]);
        
        for (let i = 1; i < unvisited.length; i++) {
            const dist = getDistance(currentPos, unvisited[i]);
            if (dist < minDist) {
                minDist = dist;
                nearestIdx = i;
            }
        }
        
        const nextNode = unvisited[nearestIdx];
        currentPath.push(nextNode);
        aiDist += minDist;
        currentPos = nextNode;
        unvisited.splice(nearestIdx, 1);
    }

    targetNodeIndex = 0;

    // Scale distances to look realistic (e.g., pixels to km)
    const pxToKm = 0.5; 
    const finalStaticDist = Math.round(staticDist * pxToKm);
    const finalAiDist = Math.round(aiDist * pxToKm);
    const fuelSaved = Math.round(((finalStaticDist - finalAiDist) / finalStaticDist) * 100);

    staticDistEl.innerText = `${finalStaticDist} km`;
    aiDistEl.innerText = `${finalAiDist} km`;
    fuelSavedEl.innerText = `${fuelSaved}%`;
    
    logEvent(`Route calculated. Optimization saved ${fuelSaved}% fuel.`, "success");
}

// Animation Loop
function render() {
    // Clear canvas
    ctx.clearRect(0, 0, width, height);
    
    drawCityGrid();
    drawPath();
    drawBins();
    updateAndDrawTruck();
    
    animationFrameId = requestAnimationFrame(render);
}

function drawCityGrid() {
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.1)';
    ctx.lineWidth = 1;
    const gridSize = 40;
    
    for (let x = 0; x < width; x += gridSize) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }
}

function drawBins() {
    bins.forEach(bin => {
        // Determine color based on fill level
        let color = '#198754'; // Green (Safe)
        if (bin.fillLevel >= CRITICAL_THRESHOLD) color = '#dc3545'; // Red (Critical)
        else if (bin.fillLevel > 50) color = '#ffc107'; // Yellow (Warning)

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(bin.x, bin.y, 7, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // Draw Fill Level Text
        ctx.fillStyle = '#333';
        ctx.font = '11px Arial';
        ctx.fillText(`${Math.round(bin.fillLevel)}%`, bin.x + 10, bin.y + 4);
    });
}

function drawPath() {
    if (!isDispatching || currentPath.length === 0) return;
    
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    
    ctx.beginPath();
    ctx.moveTo(truck.x, truck.y);
    
    for (let i = targetNodeIndex; i < currentPath.length; i++) {
        ctx.lineTo(currentPath[i].x, currentPath[i].y);
    }
    
    ctx.stroke();
    ctx.setLineDash([]);
}

function updateAndDrawTruck() {
    if (isDispatching && currentPath.length > 0 && targetNodeIndex < currentPath.length) {
        const target = currentPath[targetNodeIndex];
        const dist = getDistance(truck, target);
        
        if (dist < truck.speed) {
            // Reached bin
            truck.x = target.x;
            truck.y = target.y;
            target.fillLevel = 0; // Empty the bin
            
            logEvent(`Collected Bin #${target.id}. Capacity reset to 0%.`, "info");
            targetNodeIndex++;
            
            // Check if route complete
            if (targetNodeIndex >= currentPath.length) {
                isDispatching = false;
                btnDispatch.disabled = false;
                statusDot.className = 'dot';
                statusText.innerText = 'System Monitoring Bins...';
                logEvent("Collection route complete. Returning to monitor mode.", "success");
            }
        } else {
            // Move towards target
            const angle = Math.atan2(target.y - truck.y, target.x - truck.x);
            truck.x += Math.cos(angle) * truck.speed;
            truck.y += Math.sin(angle) * truck.speed;
        }
    }
    
    // Draw Truck (Simple Rectangle)
    ctx.fillStyle = '#0d6efd';
    ctx.fillRect(truck.x - 8, truck.y - 8, 16, 16);
    
    // Truck Label
    ctx.fillStyle = '#333';
    ctx.font = '10px Arial';
    ctx.fillText('TRUCK', truck.x - 14, truck.y - 12);
}

// Event Listeners
window.addEventListener('resize', initMap);
btnDispatch.addEventListener('click', calculateDynamicRoute);
btnReset.addEventListener('click', () => {
    systemLogs.innerHTML = '';
    initMap();
});

// Start
window.addEventListener('DOMContentLoaded', initMap);
