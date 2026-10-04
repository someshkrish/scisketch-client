import { tw } from '@/theme/colors';

export const THEME = {
    panelBg: tw.bgSecondary,     // Sage Green Panel
    surface: "bg-white",         // White cards
    textMain: tw.textPrimary,     // Dark Jungle Green
    textMuted: tw.textPrimary,     // Dark Jungle Green (more visible)
    line: tw.borderBorder     // Guide line color
};

export const CHART_CATEGORIES = {
    categorical: {
        label: "Categorical Graph",
        types: [
            { value: "column", label: "Column Chart" },
            { value: "bar", label: "Bar Chart" },
            { value: "barh", label: "Horizontal Bar Chart" },
            { value: "violin", label: "Violin Plot" },
            { value: "mean_point", label: "Mean/Median Point" },
            { value: "mean_line", label: "Mean/Median Line" }
        ],
        requires: ["xAxis", "yAxis"] // Basic requirements, grouping optional
    },
    continuous: {
        label: "Continuous Graph",
        types: [
            { value: "scatter", label: "Scatter Plot" },
            { value: "dose_response", label: "Dose Response Curve" },
            { value: "line", label: "Line Plot" }
        ],
        requires: ["xAxis", "yAxis"]
    },
    matrix: {
        label: "Matrix (2D)",
        types: [
            { value: "heatmap", label: "Heat Map" },
            { value: "well_plate", label: "Well Plate Heatmap" }
        ],
        requires: ["xAxis", "yAxis", "value"]
    },
    other: {
        label: "Other",
        types: [
            { value: "pie", label: "Pie Chart" },
            { value: "donut", label: "Donut Chart" }
        ],
        requires: ["category", "value"]
    }
};

export const flattenChartTypes = () => {
    const types = [];
    Object.keys(CHART_CATEGORIES).forEach(key => {
        types.push(...CHART_CATEGORIES[key].types.map(t => ({ ...t, category: key })));
    });
    return types;
};

export const getSelectedCategory = (selectedGraphType) => {
    if (!selectedGraphType) return null;
    for (const [key, cat] of Object.entries(CHART_CATEGORIES)) {
        if (cat.types.find(t => t.value === selectedGraphType)) return key;
    }
    return null;
};
