const fs = require('fs');
const path = 'c:/Users/kames/scisketch-client/src/components/Canvas.jsx';
let content = fs.readFileSync(path, 'utf8');

if (!content.includes('selectedBrush={selectedBrush}')) {
    content = content.replace(
        '<CanvasArea',
        '<CanvasArea\n        selectedBrush={selectedBrush}'
    );
}

fs.writeFileSync(path, content);
console.log('Passed selectedBrush to CanvasArea');
