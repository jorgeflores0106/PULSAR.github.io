// --- Configuración MQTT ---
const BROKER_HOST = '9c0ce76eea69492fbf46416f509663ee.s1.eu.hivemq.cloud';
const BROKER_PORT = 8884;
const CLIENT_ID = 'ClienteWeb_123'; 
const USERNAME = 'Luis0106';
const PASSWORD = 'Luis12345';
const KEEP_ALIVE_INTERVAL = 60;

const TOPIC_OXYGEN = 'health/monitor/oxygen';
const TOPIC_PULSE = 'health/monitor/pulse';

// Elementos de UI
const statusDisplay = document.getElementById('status-display');
const oxygenValue = document.getElementById('oxygen-value');
const pulseValue = document.getElementById('pulse-value');
const connectBtn = document.getElementById('connect-btn');
const disconnectBtn = document.getElementById('disconnect-btn');

let client = null;
let isConnected = false;

// 🔥 NUEVO: marcador de tiempo del último dato recibido
let lastDataTime = Date.now();

// --- Funciones de UI ---
function updateStatus(status, isError = false) {
    statusDisplay.textContent = status;
    statusDisplay.className = 'p-2 text-sm font-medium rounded-lg text-center ';

    if (isConnected) {
        statusDisplay.classList.add('bg-green-100', 'text-green-700');
        connectBtn.disabled = true;
        disconnectBtn.disabled = false;
    } else if (isError) {
        statusDisplay.classList.add('bg-red-200', 'text-red-800');
        connectBtn.disabled = false;
        disconnectBtn.disabled = true;
    } else {
        statusDisplay.classList.add('bg-yellow-100', 'text-yellow-700');
        connectBtn.disabled = false;
        disconnectBtn.disabled = true;
    }
}

function showMessage(message, type = 'info') {
    const tempBox = document.createElement('div');
    tempBox.className = `fixed bottom-4 left-1/2 transform -translate-x-1/2 p-3 rounded-lg text-white font-semibold z-50 transition-opacity duration-300`;
    
    if (type === 'error') tempBox.classList.add('bg-red-600');
    else if (type === 'success') tempBox.classList.add('bg-green-600');
    else tempBox.classList.add('bg-blue-600');

    tempBox.textContent = message;
    document.body.appendChild(tempBox);

    setTimeout(() => {
        tempBox.style.opacity = '0';
        setTimeout(() => tempBox.remove(), 300);
    }, 3000);
}

// --- Callbacks MQTT ---
function onConnectionLost(responseObject) {
    if (responseObject.errorCode !== 0) {
        isConnected = false;
        updateStatus("Conexión perdida: " + responseObject.errorMessage, true);
        showMessage("Conexión perdida. Intentar reconectar.", 'error');
    }
}

function onMessageArrived(message) {
    try {
        // 🔥 Marcar que llegó un dato
        lastDataTime = Date.now();

        let value = parseFloat(message.payloadString.trim());

        // Evitar quedarse con valores antiguos
        if (isNaN(value) || value <= 0) value = 0;

        // --- OXIGENACIÓN ---
        if (message.destinationName === TOPIC_OXYGEN) {
            oxygenValue.textContent = value.toFixed(1);

            const card = oxygenValue.closest('.data-card');
            if (value < 90 && value > 0) {
                card.classList.remove('border-green-500');
                card.classList.add('border-yellow-500');
            } else {
                card.classList.remove('border-yellow-500');
                card.classList.add('border-green-500');
            }
        }

        // --- PULSACIONES ---
        else if (message.destinationName === TOPIC_PULSE) {
            pulseValue.textContent = Math.round(value);

            const card = pulseValue.closest('.data-card');

            if ((value > 100 || value < 50) && value > 0) {
                card.classList.remove('border-red-500');
                card.classList.add('border-yellow-500');
            } else {
                card.classList.remove('border-yellow-500');
                card.classList.add('border-red-500');
            }

            updatePulseChart(value);
        }

    } catch (e) {
        console.error("Error al procesar el mensaje MQTT:", e);
    }
}

function onConnect() {
    isConnected = true;
    updateStatus("Conectado a wss://" + BROKER_HOST + ":" + BROKER_PORT);
    showMessage("¡Conexión MQTT exitosa! Suscribiendo a tópicos.", 'success');
    client.subscribe(TOPIC_OXYGEN);
    client.subscribe(TOPIC_PULSE);
}

// --- Funciones de Conexión ---
function connectToMqtt() {
    if (client && client.isConnected()) {
        showMessage("Ya estás conectado.");
        return;
    }

    updateStatus("Intentando conectar a " + BROKER_HOST + "...");

    try {
        client = new Paho.MQTT.Client(BROKER_HOST, BROKER_PORT, "/mqtt", CLIENT_ID);
        client.onConnectionLost = onConnectionLost;
        client.onMessageArrived = onMessageArrived;

        const options = {
            useSSL: true,
            timeout: 5,
            userName: USERNAME,
            password: PASSWORD,
            keepAliveInterval: KEEP_ALIVE_INTERVAL,
            onSuccess: onConnect,
            onFailure: (message) => {
                isConnected = false;
                updateStatus("Fallo en la conexión: " + message.errorMessage, true);
                showMessage("Error de conexión MQTT. Revisa la consola.", 'error');
            }
        };
        client.connect(options);
    } catch (e) {
        isConnected = false;
        updateStatus("Error de cliente: " + e.message, true);
        showMessage("Error grave en el cliente MQTT.", 'error');
        console.error("Error en connectToMqtt:", e);
    }
}

function disconnectFromMqtt() {
    if (client && client.isConnected()) {
        client.disconnect();
        isConnected = false;
        updateStatus("Desconectado");
        oxygenValue.textContent = '--';
        pulseValue.textContent = '--';
        showMessage("Desconexión exitosa.", 'info');
    } else {
        updateStatus("Desconectado");
    }
}

// --- Eventos ---
connectBtn.addEventListener('click', connectToMqtt);
disconnectBtn.addEventListener('click', disconnectFromMqtt);

// ======================
//  GRÁFICO DE PULSACIONES
// ======================
let chart = null;

function initPulseChart() {
    const ctx = document.getElementById('pulse-chart').getContext('2d');

    chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: "Pulsaciones (BPM)",
                data: [],
                borderWidth: 2,
                borderColor: "rgb(255, 70, 70)",
                pointRadius: 0,
                tension: 0.3,
            }]
        },
        options: {
            scales: {
                y: { ticks: { color: "white" }, grid: { display: false } },
                x: { ticks: { color: "white" }, grid: { display: false } }
            },
            plugins: {
                legend: { labels: { color: "white" } }
            }
        }
    });
}

setTimeout(initPulseChart, 500);

function updatePulseChart(newValue) {
    if (!chart) return;

    let now = new Date().toLocaleTimeString();

    chart.data.labels.push(now);
    chart.data.datasets[0].data.push(newValue);

    if (chart.data.labels.length > 20) {
        chart.data.labels.shift();
        chart.data.datasets[0].data.shift();
    }

    chart.update();
}

// ==========================================
//   🔥 AUTOLIMPIEZA SI NO LLEGAN DATOS
// ==========================================
setInterval(() => {
    const now = Date.now();

    // Si pasan más de 1500 ms sin datos del sensor → limpiar
    if (now - lastDataTime > 1500) {

        // Oxígeno
        oxygenValue.textContent = "0.0";
        const oxyCard = oxygenValue.closest('.data-card');
        oxyCard.classList.remove('border-yellow-500');
        oxyCard.classList.add('border-green-500');

        // Pulso
        pulseValue.textContent = "0";
        const pCard = pulseValue.closest('.data-card');
        pCard.classList.remove('border-yellow-500');
        pCard.classList.add('border-red-500');

        // Actualizar gráfico con 0
        updatePulseChart(0);
    }
}, 500);
