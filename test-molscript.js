const { MolScriptBuilder: MS } = require('molstar/lib/mol-script/language/builder');
const { StructureSelectionQueries: Q } = require('molstar/lib/mol-plugin-state/helpers/structure-selection-query');

const lig = Q.ligand.expression;
const nonStd = Q.nonStandardPolymer.expression; // or Q.modified if exists
const combined = MS.struct.combinator.merge([lig, nonStd]);

const excludeConnector = MS.struct.modifier.exceptBy({
    0: Q.polymer.expression,
    by: MS.struct.modifier.includeSurroundings({
        0: combined,
        radius: 2.0,
        asWholeResidues: true
    })
});

console.log(JSON.stringify(excludeConnector, null, 2));
