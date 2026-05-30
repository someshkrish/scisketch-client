const BASE_URL = 'http://127.0.0.1:5000/api/chart';

export const generateMatplotlibChart = async (type, data, config = {}) => {
    const endpoint = `${BASE_URL}/${type}/base64`;
    
    // Prepare payload based on type
    let payload = {
        title: config.title || `${type.charAt(0).toUpperCase() + type.slice(1)} Chart`,
        x_label: config.xAxis || 'X Axis',
        y_label: config.yAxis || 'Y Axis',
        ...config
    };

    if (type === 'heatmap') {
        payload.matrix = data;
    } else if (type === 'box') {
        payload.data = data;
    } else {
        payload.data = data.map(item => ({
            label: item.label || item.x,
            value: item.value || item.y
        }));
    }

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Failed to generate chart');
        }

        return await response.json();
    } catch (error) {
        console.error(`Error generating ${type} chart:`, error);
        throw error;
    }
};
