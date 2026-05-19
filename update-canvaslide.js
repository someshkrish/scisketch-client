const fs = require('fs');

const path = 'c:/Users/kames/scisketch-client/src/components/CanvaSlide.jsx';
let content = fs.readFileSync(path, 'utf8');

if (!content.includes('useState(')) {
    content = content.replace(
        'import { useEffect, useReducer, useMemo, useCallback } from "react";',
        'import { useEffect, useReducer, useMemo, useCallback, useState } from "react";'
    );
}

if (!content.includes('const [selectedBrush, setSelectedBrush]')) {
    content = content.replace(
        'const [state, dispatch] = useReducer(slidesReducer, null, initializer);',
        'const [state, dispatch] = useReducer(slidesReducer, null, initializer);\n  const [selectedBrush, setSelectedBrush] = useState(null);'
    );
}

content = content.replace(
    '<SideBar showRuler={showRuler} onAddShape={handleAddShape} />',
    '<SideBar showRuler={showRuler} onAddShape={handleAddShape} selectedBrush={selectedBrush} onSelectBrush={setSelectedBrush} />'
);

content = content.replace(
    'activeSlide={activeSlide}',
    'activeSlide={activeSlide}\n        selectedBrush={selectedBrush}'
);

fs.writeFileSync(path, content);
console.log('Updated CanvaSlide.jsx');
