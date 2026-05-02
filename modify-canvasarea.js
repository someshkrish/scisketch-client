const fs = require('fs');
const path = 'c:/Users/kames/scisketch-client/src/components/canva/CanvasArea.jsx';
let content = fs.readFileSync(path, 'utf8');

if (!content.includes('selectedBrush,')) {
    content = content.replace(
        'const CanvasArea = ({',
        'const CanvasArea = ({\n  selectedBrush,'
    );
}

fs.writeFileSync(path, content);
console.log('Passed selectedBrush to CanvasArea params');
