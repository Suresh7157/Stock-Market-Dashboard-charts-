// ============================================
// CONFIGURATION & STATE MANAGEMENT
// ============================================

const CONFIG = {
    API_KEY: 'YOUR_API_KEY_HERE', // Replace with your Finnhub API key (free at finnhub.io)
    API_BASE_URL: 'https://finnhub.io/api/v1',
    POLL_INTERVAL: 12000, // 12 seconds
    STOCKS: ['AAPL', 'MSFT', 'GOOGL', 'TSLA', 'AMZN', 'SSNLF', 'MRF.NS', 'BBKEF', 'RLME'],
    STOCK_NAMES: {
        AAPL: 'Apple Inc.',
        MSFT: 'Microsoft Corp.',
        GOOGL: 'Alphabet Inc.',
        TSLA: 'Tesla Inc.',
        AMZN: 'Amazon.com Inc.',
        SSNLF: 'Samsung Electronics',
        'MRF.NS': 'MRF Limited',
        BBKEF: 'Vivo (BBK Electronics)',
        RLME: 'Realme'
    },
    CHART_MAX_POINTS: 50
};

const state = {
    selectedStock: 'AAPL',
    currentPrices: {},
    historicalData: {},
    pollingIntervalId: null,
    isTracking: false,
    chartInstance: null,
    previousPrices: {},
    timeRange: '1D'
};

// ============================================
// DOM ELEMENTS
// ============================================

const elements = {
    stocksGrid: document.getElementById('stocksGrid'),
    searchStock: document.getElementById('searchStock'),
    stockSelect: document.getElementById('stockSelect'),
    timeRange: document.getElementById('timeRange'),
    startBtn: document.getElementById('startBtn'),
    stopBtn: document.getElementById('stopBtn'),
    refreshBtn: document.getElementById('refreshBtn'),
    chartTitle: document.getElementById('chartTitle'),
    trendIndicator: document.getElementById('trendIndicator'),
    lastUpdated: document.getElementById('lastUpdated'),
    priceChart: document.getElementById('priceChart'),
    errorToast: document.getElementById('errorToast'),
    clock: document.getElementById('clock'),
    themeToggle: document.getElementById('themeToggle')
};

// ============================================
// INITIALIZATION
// ============================================

function init() {
    setupEventListeners();
    updateClock();
    setInterval(updateClock, 1000);
    initializeHistoricalData();
    loadTheme();
}

function setupEventListeners() {
    elements.startBtn.addEventListener('click', startPolling);
    elements.stopBtn.addEventListener('click', stopPolling);
    elements.refreshBtn.addEventListener('click', manualRefresh);
    elements.searchStock.addEventListener('input', handleSearch);
    elements.stockSelect.addEventListener('change', handleStockSelection);
    elements.timeRange.addEventListener('change', handleTimeRangeChange);
    elements.themeToggle.addEventListener('click', toggleTheme);
    window.addEventListener('beforeunload', cleanup);
}

function initializeHistoricalData() {
    CONFIG.STOCKS.forEach(symbol => {
        state.historicalData[symbol] = [];
    });
}

// ============================================
// API FUNCTIONS
// ============================================

async function fetchStockData(symbol) {
    try {
        // Using Finnhub API - Free tier allows 60 calls/minute
        const response = await fetch(
            `${CONFIG.API_BASE_URL}/quote?symbol=${symbol}&token=${CONFIG.API_KEY}`
        );
        
        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }
        
        const data = await response.json();
        
        // Finnhub returns: c (current), d (change), dp (percent change), h (high), l (low), o (open), pc (previous close)
        return {
            symbol,
            price: data.c || generateMockPrice(symbol),
            change: data.d || 0,
            changePercent: data.dp || 0,
            timestamp: Date.now()
        };
    } catch (error) {
        console.warn(`API fetch failed for ${symbol}, using mock data:`, error.message);
        return generateMockData(symbol);
    }
}

async function fetchAllStocks() {
    const promises = CONFIG.STOCKS.map(symbol => fetchStockData(symbol));
    const results = await Promise.all(promises);
    
    results.forEach(data => {
        updateStockState(data);
    });
    
    return results;
}

// ============================================
// MOCK DATA GENERATION (Fallback)
// ============================================

function generateMockPrice(symbol) {
    const basePrices = {
        AAPL: 175,
        MSFT: 380,
        GOOGL: 140,
        TSLA: 245,
        AMZN: 155,
        SSNLF: 52,
        'MRF.NS': 125000,
        BBKEF: 45,
        RLME: 38
    };
    return basePrices[symbol] || 100;
}

function generateMockData(symbol) {
    const basePrice = state.currentPrices[symbol]?.price || generateMockPrice(symbol);
    const volatility = 0.002; // 0.2% volatility
    const change = (Math.random() - 0.5) * 2 * volatility * basePrice;
    const newPrice = basePrice + change;
    const changePercent = (change / basePrice) * 100;
    
    return {
        symbol,
        price: parseFloat(newPrice.toFixed(2)),
        change: parseFloat(change.toFixed(2)),
        changePercent: parseFloat(changePercent.toFixed(2)),
        timestamp: Date.now()
    };
}

// ============================================
// STATE MANAGEMENT
// ============================================

function updateStockState(data) {
    // Store previous price for animation
    if (state.currentPrices[data.symbol]) {
        state.previousPrices[data.symbol] = state.currentPrices[data.symbol].price;
    }
    
    state.currentPrices[data.symbol] = data;
    
    // Add to historical data
    if (!state.historicalData[data.symbol]) {
        state.historicalData[data.symbol] = [];
    }
    
    state.historicalData[data.symbol].push({
        price: data.price,
        timestamp: data.timestamp
    });
    
    // Keep only last N points
    if (state.historicalData[data.symbol].length > CONFIG.CHART_MAX_POINTS) {
        state.historicalData[data.symbol].shift();
    }
}

// ============================================
// POLLING CONTROL
// ============================================

async function startPolling() {
    if (state.isTracking) return;
    
    state.isTracking = true;
    elements.startBtn.disabled = true;
    elements.stopBtn.disabled = false;
    
    // Initial fetch
    await updateDashboard();
    
    // Start polling
    state.pollingIntervalId = setInterval(async () => {
        await updateDashboard();
    }, CONFIG.POLL_INTERVAL);
}

function stopPolling() {
    if (!state.isTracking) return;
    
    state.isTracking = false;
    elements.startBtn.disabled = false;
    elements.stopBtn.disabled = true;
    
    if (state.pollingIntervalId) {
        clearInterval(state.pollingIntervalId);
        state.pollingIntervalId = null;
    }
}

async function manualRefresh() {
    elements.refreshBtn.disabled = true;
    elements.refreshBtn.textContent = 'Refreshing...';
    
    await updateDashboard();
    
    setTimeout(() => {
        elements.refreshBtn.disabled = false;
        elements.refreshBtn.textContent = 'Refresh';
    }, 1000);
}

function cleanup() {
    stopPolling();
}

// ============================================
// DASHBOARD UPDATE
// ============================================

async function updateDashboard() {
    try {
        await fetchAllStocks();
        renderStockCards();
        updateChart();
        updateLastUpdatedTime();
    } catch (error) {
        showError('Failed to update dashboard: ' + error.message);
    }
}

function renderStockCards() {
    const searchTerm = elements.searchStock.value.toLowerCase();
    const filteredStocks = CONFIG.STOCKS.filter(symbol => {
        const name = CONFIG.STOCK_NAMES[symbol].toLowerCase();
        return symbol.toLowerCase().includes(searchTerm) || name.includes(searchTerm);
    });

    const cardsHTML = filteredStocks.map(symbol => {
        const data = state.currentPrices[symbol];
        if (!data) return '';
        
        const isPositive = data.change >= 0;
        const trend = calculateTrend(symbol);
        const prevPrice = state.previousPrices[symbol];
        const priceChanged = prevPrice && prevPrice !== data.price;
        const animationClass = priceChanged ? (data.price > prevPrice ? 'price-up' : 'price-down') : '';
        const isSelected = symbol === state.selectedStock;
        
        return `
            <div class="stock-card ${animationClass} ${isSelected ? 'selected' : ''}" data-symbol="${symbol}" onclick="selectStock('${symbol}')">
                <div class="stock-header">
                    <div>
                        <div class="stock-symbol">${symbol}</div>
                        <div class="stock-name">${CONFIG.STOCK_NAMES[symbol]}</div>
                    </div>
                    <div class="stock-trend trend-${trend.toLowerCase()}">
                        ${trend}
                    </div>
                </div>
                <div class="stock-price">$${data.price.toFixed(2)}</div>
                <div class="stock-change ${isPositive ? 'change-positive' : 'change-negative'}">
                    <span>${isPositive ? '▲' : '▼'}</span>
                    <span>$${Math.abs(data.change).toFixed(2)} (${isPositive ? '+' : ''}${data.changePercent.toFixed(2)}%)</span>
                </div>
                <div class="sparkline">
                    ${renderSparkline(symbol)}
                </div>
            </div>
        `;
    }).join('');
    
    elements.stocksGrid.innerHTML = cardsHTML || '<div style="grid-column: 1/-1; text-align: center; color: var(--text-secondary); padding: 2rem;">No stocks found</div>';
}

function renderSparkline(symbol) {
    const data = state.historicalData[symbol] || [];
    if (data.length < 2) return '';
    
    const prices = data.map(d => d.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const range = max - min || 1;
    
    const points = prices.map((price, i) => {
        const x = (i / (prices.length - 1)) * 100;
        const y = 100 - ((price - min) / range) * 100;
        return `${x},${y}`;
    }).join(' ');
    
    const lastPrice = prices[prices.length - 1];
    const firstPrice = prices[0];
    const color = lastPrice >= firstPrice ? 'var(--accent-success)' : 'var(--accent-danger)';
    
    return `
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline
                points="${points}"
                fill="none"
                stroke="${color}"
                stroke-width="2"
                opacity="0.8"
            />
        </svg>
    `;
}

// ============================================
// TREND DETECTION
// ============================================

function calculateTrend(symbol) {
    const data = state.historicalData[symbol] || [];
    if (data.length < 5) return 'SIDEWAYS';
    
    const recentData = data.slice(-5);
    const sma = calculateMovingAverage(recentData.map(d => d.price));
    const currentPrice = recentData[recentData.length - 1].price;
    const previousPrice = recentData[0].price;
    
    const percentChange = ((currentPrice - previousPrice) / previousPrice) * 100;
    
    if (percentChange > 0.5) return 'UPTREND';
    if (percentChange < -0.5) return 'DOWNTREND';
    return 'SIDEWAYS';
}

function calculateMovingAverage(prices) {
    if (prices.length === 0) return 0;
    const sum = prices.reduce((acc, price) => acc + price, 0);
    return sum / prices.length;
}

// ============================================
// CHART RENDERING
// ============================================

function updateChart() {
    const symbol = state.selectedStock;
    const data = state.historicalData[symbol] || [];
    
    if (data.length === 0) return;
    
    const canvas = elements.priceChart;
    const ctx = canvas.getContext('2d');
    
    // Set canvas size
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    
    const width = canvas.width;
    const height = canvas.height;
    const padding = 40;
    const chartWidth = width - padding * 2;
    const chartHeight = height - padding * 2;
    
    // Clear canvas
    ctx.clearRect(0, 0, width, height);
    
    // Get prices and calculate range
    const prices = data.map(d => d.price);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const priceRange = maxPrice - minPrice || 1;
    
    // Draw grid lines
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--border-color');
    ctx.lineWidth = 1;
    
    for (let i = 0; i <= 5; i++) {
        const y = padding + (chartHeight / 5) * i;
        ctx.beginPath();
        ctx.moveTo(padding, y);
        ctx.lineTo(width - padding, y);
        ctx.stroke();
    }
    
    // Draw price labels
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary');
    ctx.font = '12px Segoe UI';
    ctx.textAlign = 'right';
    
    for (let i = 0; i <= 5; i++) {
        const price = maxPrice - (priceRange / 5) * i;
        const y = padding + (chartHeight / 5) * i;
        ctx.fillText(`$${price.toFixed(2)}`, padding - 10, y + 4);
    }
    
    // Draw line chart
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent-primary');
    ctx.lineWidth = 2;
    ctx.beginPath();
    
    data.forEach((point, i) => {
        const x = padding + (chartWidth / (data.length - 1)) * i;
        const y = padding + chartHeight - ((point.price - minPrice) / priceRange) * chartHeight;
        
        if (i === 0) {
            ctx.moveTo(x, y);
        } else {
            ctx.lineTo(x, y);
        }
    });
    
    ctx.stroke();
    
    // Draw gradient fill
    const gradient = ctx.createLinearGradient(0, padding, 0, height - padding);
    gradient.addColorStop(0, 'rgba(59, 130, 246, 0.2)');
    gradient.addColorStop(1, 'rgba(59, 130, 246, 0)');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(padding, height - padding);
    
    data.forEach((point, i) => {
        const x = padding + (chartWidth / (data.length - 1)) * i;
        const y = padding + chartHeight - ((point.price - minPrice) / priceRange) * chartHeight;
        ctx.lineTo(x, y);
    });
    
    ctx.lineTo(width - padding, height - padding);
    ctx.closePath();
    ctx.fill();
    
    // Draw time labels
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary');
    ctx.textAlign = 'center';
    
    const timePoints = [0, Math.floor(data.length / 2), data.length - 1];
    timePoints.forEach(i => {
        if (data[i]) {
            const x = padding + (chartWidth / (data.length - 1)) * i;
            const time = new Date(data[i].timestamp).toLocaleTimeString('en-US', { 
                hour: '2-digit', 
                minute: '2-digit' 
            });
            ctx.fillText(time, x, height - padding + 20);
        }
    });
    
    // Update chart title and trend
    elements.chartTitle.textContent = `${CONFIG.STOCK_NAMES[symbol]} (${symbol})`;
    
    const trend = calculateTrend(symbol);
    elements.trendIndicator.textContent = trend;
    elements.trendIndicator.className = `trend-indicator stock-trend trend-${trend.toLowerCase()}`;
}

// ============================================
// USER INTERACTIONS
// ============================================

function selectStock(symbol) {
    state.selectedStock = symbol;
    elements.stockSelect.value = symbol;
    renderStockCards();
    updateChart();
}

function handleStockSelection(e) {
    selectStock(e.target.value);
}

function handleTimeRangeChange(e) {
    state.timeRange = e.target.value;
    // In a real app, this would fetch different historical data
    // For this demo, we'll just update the display
    updateChart();
}

function handleSearch() {
    renderStockCards();
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

function updateClock() {
    const now = new Date();
    const timeString = now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
    elements.clock.textContent = timeString;
}

function updateLastUpdatedTime() {
    const now = new Date();
    const timeString = now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
    });
    elements.lastUpdated.textContent = `Updated: ${timeString}`;
}

function showError(message) {
    elements.errorToast.textContent = message;
    elements.errorToast.classList.add('show');
    
    setTimeout(() => {
        elements.errorToast.classList.remove('show');
    }, 3000);
}

// ============================================
// THEME TOGGLE
// ============================================

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    
    document.documentElement.setAttribute('data-theme', newTheme);
    elements.themeToggle.textContent = newTheme === 'light' ? '☀️' : '🌙';
    
    localStorage.setItem('theme', newTheme);
    
    // Redraw chart with new colors
    if (state.historicalData[state.selectedStock]?.length > 0) {
        updateChart();
    }
}

function loadTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    elements.themeToggle.textContent = savedTheme === 'light' ? '☀️' : '🌙';
}

// ============================================
// START APPLICATION
// ============================================

document.addEventListener('DOMContentLoaded', init);

// Make selectStock available globally for onclick handlers
window.selectStock = selectStock;
