import TextEditPanel from "./TextEditPanel";
import ShapeEditPanel from "./ShapeEditPanel";
import LineEditPanel from "./LineEditPanel";
import ImageEditPanel from "./ImageEditPanel";

export const EDIT_PANEL_REGISTRY = {
    // Text editors
    text: TextEditPanel,
    label: TextEditPanel,

    // Generic alias kept for backward-compat
    shape: ShapeEditPanel,

    // Map concrete basic shape types to the ShapeEditPanel
    rect: ShapeEditPanel,
    rectangle: ShapeEditPanel,
    circle: ShapeEditPanel,
    ellipse: ShapeEditPanel,
    polygon: ShapeEditPanel,
    regularPolygon: ShapeEditPanel,
    path: ShapeEditPanel,
    star: ShapeEditPanel,
    wedge: ShapeEditPanel,
    ring: ShapeEditPanel,
    arc: ShapeEditPanel,
    
    // Custom shape definitions
    triangle: ShapeEditPanel,
    pentagon: ShapeEditPanel,
    hexagon: ShapeEditPanel,

    // Line-like shapes should use the Line editor
    line: LineEditPanel,
    arrow: LineEditPanel,
    polyline: LineEditPanel,
    connector: LineEditPanel,
    "pattern-line": LineEditPanel,
    freehand: LineEditPanel,
    pencil: LineEditPanel,

    // Biology shapes
    bioCell: ShapeEditPanel,
    bioMitochondria: ShapeEditPanel,
    bioProtein: ShapeEditPanel,
    bioRibosome: ShapeEditPanel,
    bioPath: ShapeEditPanel,
    bioDNA: ShapeEditPanel,
    bioChromosome: ShapeEditPanel,
    bioNeuron: ShapeEditPanel,
    bioVirus: ShapeEditPanel,
    bioAntibody: ShapeEditPanel,
    bioEnzyme: ShapeEditPanel,
    bioAnimalCell: ShapeEditPanel,
    bioPlantCell: ShapeEditPanel,
    bioBasePair: ShapeEditPanel,
    bioProteinChain: ShapeEditPanel,

    // Diagram / Flowchart shapes
    diamond: ShapeEditPanel,
    parallelogram: ShapeEditPanel,
    trapezoid: ShapeEditPanel,
    heart: ShapeEditPanel,
    cloud: ShapeEditPanel,
    cross: ShapeEditPanel,
    arrowShape: ShapeEditPanel,
    database: ShapeEditPanel,
    document: ShapeEditPanel,
    delay: ShapeEditPanel,
    flowOr: ShapeEditPanel,
    storedData: ShapeEditPanel,

    // Specific editors
    image: ImageEditPanel,
    img: ImageEditPanel,
    sprite: ImageEditPanel
};