import React from 'react';
import Plot from 'react-plotly.js';

const GraphView = ({ currentGraph }) => {
    if (!currentGraph) return null;

    return (
        <div className="flex-1 bg-white relative p-4 flex flex-col items-center justify-center">
            <div className="mb-4 text-center">
                <h2 className="text-xl font-semibold text-[#2D4A3E]">{currentGraph.name}</h2>
                <p className="text-sm text-gray-500">
                    Type: {currentGraph.type} | X: {currentGraph.config.xAxis} | Y: {currentGraph.config.yAxis}
                </p>
            </div>
            <div className="w-full h-full flex items-center justify-center">
            <Plot
                data={currentGraph.plotData}
                layout={{
                    ...currentGraph.layout,
                    width: undefined, 
                    height: undefined,
                    autosize: true,
                    dragmode: 'zoom'
                }}
                style={{ width: "100%", height: "100%" }}
                useResizeHandler={true}
                config={{ displayModeBar: 'hover', scrollZoom: true }}
            />
            </div>
        </div>
    );
};

export default GraphView;
