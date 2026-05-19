# Shape Utilities - Usage Guide

## Overview
The `shapeUtils.js` file contains all shared shape rendering logic for both SVG (thumbnails) and Konva (canvas). This eliminates code duplication and ensures consistency.

## File Structure

```
/utils/shapeUtils.js          - Shared utilities
/slides/SlideThumbnail.jsx    - SVG renderer (thumbnails)
/canva/CanvasArea.jsx          - Konva renderer (main canvas)
```

## How to Use in CanvasArea.jsx

### 1. Update Imports
Replace the old imports with:

```javascript
import { KonvaShapeRenderer, getArrowBBox, getNodeBox } from '../utils/shapeUtils';
```

### 2. Simplify renderShape Function

**BEFORE (old code):**
```javascript
const renderShape = (shape) => {
  // ... 200+ lines of switch cases ...
  
  switch (shape.type) {
    case "rect":
      return <Rect {...commonProps} stroke={"transparent"} />;
    
    case "circle": {
      const radius = Number(shape.radius);
      if (!Number.isFinite(radius)) return null;
      const fillProps = GradientUtils.getKonvaGradientProps(shape);
      return <Circle {...commonProps} radius={radius} {...fillProps} stroke={"transparent"} />;
    }
    
    // ... many more cases ...
  }
};
```

**AFTER (new code):**
```javascript
const renderShape = (shape) => {
  const isHovered = hoveredId === shape.id;
  const isSelected = selectedIds.includes(shape.id);

  const commonProps = {
    key: shape.id,
    id: shape.id,
    name: "selectable",
    ...shape,
    draggable: !shape.locked,
    onDragStart: (e) => handleDragStart(e, shape.id),
    onDragMove: (e) => { /* ... drag logic ... */ },
    onDragEnd: (e) => { /* ... drag end logic ... */ },
    onTransformEnd: (e) => handleTransform(e, shape.id),
    onClick: (e) => handleSelect(e, shape.id),
    onMouseEnter: (e) => { /* ... hover logic ... */ },
    onMouseLeave: () => { /* ... hover logic ... */ },
    shadowForStrokeEnabled: false,
    onContextMenu: (e) => { /* ... context menu logic ... */ }
  };

  // Use the shared renderer!
  return KonvaShapeRenderer.render(shape, commonProps);
};
```

### 3. Use Shared Utilities

**Already exported and ready to use:**
- `getArrowBBox(points)` - Calculate arrow bounding box
- `getNodeBox(node, shape)` - Get node dimensions
- `GradientUtils` - If you need gradient utilities directly

## Benefits

### ✅ Single Source of Truth
- Add a new shape type once in `shapeUtils.js`
- Automatically works in both thumbnail and canvas

### ✅ Consistency
- Shapes render identically in thumbnails and canvas
- No discrepancies between preview and actual canvas

### ✅ Maintainability
- Change shape behavior in one place
- No need to update two separate files

### ✅ Less Code
- Eliminated ~200 lines of duplicate code from CanvasArea
- Thumbnail component reduced from 300+ to ~50 lines

## Adding a New Shape Type

Just update `shapeUtils.js`:

```javascript
// In SVGShapeRenderer.render()
case 'triangle':
  return (
    <polygon
      {...commonProps}
      points={`${shape.x1},${shape.y1} ${shape.x2},${shape.y2} ${shape.x3},${shape.y3}`}
      transform={transform}
    />
  );

// In KonvaShapeRenderer.render()
case 'triangle':
  return (
    <Line
      {...commonProps}
      points={[shape.x1, shape.y1, shape.x2, shape.y2, shape.x3, shape.y3]}
      closed={true}
    />
  );
```

That's it! Both thumbnail and canvas will support triangles.

## Example: Complete CanvasArea Integration

```javascript
import { KonvaShapeRenderer, getArrowBBox, getNodeBox } from '../utils/shapeUtils';

const CanvasArea = ({ ... }) => {
  // ... all your existing hooks and functions ...

  const renderShape = (shape) => {
    // Build commonProps with all your event handlers
    const commonProps = {
      key: shape.id,
      id: shape.id,
      name: "selectable",
      ...shape,
      draggable: !shape.locked,
      onDragStart: (e) => handleDragStart(e, shape.id),
      onDragEnd: (e) => {
        const node = e.target;
        setIsDragging(false);
        
        if (shape.type === "text") {
          handleDragEnd({ target: { position: () => ({ x: node.x(), y: node.y() }) } }, shape.id);
          return;
        }

        const { width, height } = getNodeBox(node, shape);
        handleDragEnd(
          { target: { position: () => ({ x: node.x() - width / 2, y: node.y() - height / 2 }) } },
          shape.id
        );
      },
      onClick: (e) => handleSelect(e, shape.id),
      onMouseEnter: (e) => { /* hover logic */ },
      onMouseLeave: () => { /* hover logic */ },
      onContextMenu: (e) => { /* context menu logic */ }
    };

    // That's it! Let the shared renderer handle the rest
    return KonvaShapeRenderer.render(shape, commonProps);
  };

  return (
    <Stage>
      <Layer>
        {figure?.map(shape => renderShape(shape))}
      </Layer>
    </Stage>
  );
};
```

## Migration Checklist

- [ ] Create `/utils/shapeUtils.js` with the provided code
- [ ] Update `SlideThumbnail.jsx` to use `SVGShapeRenderer`
- [ ] Update `CanvasArea.jsx` imports
- [ ] Replace `renderShape` switch statement with `KonvaShapeRenderer.render()`
- [ ] Test all shape types render correctly
- [ ] Test interactions (drag, select, transform) still work
- [ ] Verify thumbnails match canvas appearance

## Notes

- The `commonProps` object in CanvasArea contains your interaction logic (drag, click, etc.)
- The shared renderer only handles the visual rendering
- This separation keeps your business logic separate from rendering logic