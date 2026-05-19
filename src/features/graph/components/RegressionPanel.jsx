import React, { useState, useMemo, useEffect } from 'react';
import CustomDropdown from '@/components/ui/CustomDropdown';

export default function RegressionPanel({ data, columns, onClose, initialType }) {
  const [xCol, setXCol] = useState('');
  const [yCol, setYCol] = useState('');
  
  // Map menu types to internal types
  const mapType = (t) => {
    switch (t) {
      case 'Simple Linear Regression': return 'linear';
      case 'Nonlinear Regression (Curve Fit)': return 'polynomial';
      case 'Simple Logistic Regression': return 'logistic'; 
      case 'Power': return 'power';
      case 'Logarithmic': return 'logarithmic';
      case 'Exponential': return 'exponential';
      case 'Polynomial': return 'polynomial';
      default: return 'linear';
    }
  };

  const [type, setType] = useState(mapType(initialType) || 'linear');
  const [result, setResult] = useState(null);
  const [polyOrder, setPolyOrder] = useState(2);

  useEffect(() => {
    if (initialType) setType(mapType(initialType));
  }, [initialType]);

  const colOptions = useMemo(() => 
    columns.map(c => ({ value: c, label: c })), 
    [columns]
  );
  
  const typeOptions = [
    { value: 'linear', label: 'Simple Linear Regression' },
    { value: 'exponential', label: 'Exponential' },
    { value: 'logarithmic', label: 'Logarithmic' },
    { value: 'power', label: 'Power Analysis' },
    { value: 'polynomial', label: 'Polynomial / Nonlinear' },
    { value: 'logistic', label: 'Logistic Regression' },
  ];

  const [isLoading, setIsLoading] = useState(false);

  const handleCalculate = async () => {
    if (!xCol || !yCol) return;

    // Prepare data: filter valid numbers
    const points = [];
    data.forEach(row => {
      const x = parseFloat(row[xCol]);
      const y = parseFloat(row[yCol]);
      if (!isNaN(x) && !isNaN(y)) {
        points.push([x, y]);
      }
    });

    if (points.length < 2) {
      setResult({ error: 'Not enough valid data points.' });
      return;
    }

    if (type === 'logistic') {
      setResult({ error: 'Logistic regression not yet implemented.' }); 
      return;
    }

    setIsLoading(true);
    setResult(null);

    try {
      const response = await fetch('http://127.0.0.1:5000/api/analytics/regression', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          points: points,
          type: type,
          order: polyOrder
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setResult({ error: data.error || 'Calculation failed on server.' });
      } else {
        setResult(data);
      }
    } catch (e) {
      console.error(e);
      setResult({ error: 'Failed to connect to the analytics server.' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="absolute top-12 right-4 bg-white shadow-xl border border-gray-200 rounded-lg p-4 w-80 z-50 flex flex-col gap-4">
      <div className="flex justify-between items-center border-b pb-2">
        <h3 className="font-semibold text-sm text-gray-700">
           {initialType || 'Regression Analysis'}
        </h3>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">&times;</button>
      </div>

      <div className="flex flex-col gap-3">
        <CustomDropdown 
          label="X Axis Column" 
          options={colOptions} 
          value={xCol} 
          onChange={setXCol} 
          placeholder="Select X..."
        />
        <CustomDropdown 
          label="Y Axis Column" 
          options={colOptions} 
          value={yCol} 
          onChange={setYCol} 
          placeholder="Select Y..."
        />

        <CustomDropdown 
          label="Algorithm / Type" 
          options={typeOptions} 
          value={type} 
          onChange={setType} 
        />
        
        {type === 'polynomial' && (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-600">Polynomial Order</label>
            <input 
              type="number" 
              min="2" 
              max="10" 
              value={polyOrder} 
              onChange={(e) => setPolyOrder(parseInt(e.target.value) || 2)}
              className="border border-gray-300 rounded px-2 py-1 text-sm"
            />
          </div>
        )}

        <button 
          onClick={handleCalculate}
          disabled={isLoading}
          className={`text-white text-sm font-medium py-2 rounded transition-colors mt-2 ${isLoading ? 'bg-blue-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
        >
          {isLoading ? 'Calculating...' : 'Calculate Regression'}
        </button>
      </div>

      {result && (
        <div className="mt-2 bg-gray-50 p-2 rounded text-sm border border-gray-100">
          {result.error ? (
            <p className="text-red-500 text-xs">{result.error}</p>
          ) : (
            <div className="flex flex-col gap-1">
              <p className="font-semibold text-xs text-gray-500 uppercase">Results</p>
              <p className="font-mono text-xs break-all">
                <span className="font-bold">Eq:</span> {result.equation || result.string}
              </p>
              <p className="font-mono text-xs">
                <span className="font-bold">R²:</span> {result.r2 ? result.r2.toFixed(4) : 'N/A'}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
