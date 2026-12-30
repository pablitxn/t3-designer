import type { SurveyKey } from '@t3-designer/scene-schema'
import type { Locale } from '../../i18n/locale'

type Phrase = [string, string, string]
const index = { es: 0, en: 1, fr: 2 }

export const rooms = {
  'bedroom-1': ['Dormitorio 1', 'Bedroom 1', 'Chambre 1'],
  'bedroom-2': ['Dormitorio 2', 'Bedroom 2', 'Chambre 2'],
  closet: ['Armario', 'Closet', 'Placard'],
  living: ['Living', 'Living room', 'Séjour'],
  kitchen: ['Cocina', 'Kitchen', 'Cuisine'],
  counter: ['Mesadas', 'Counters', 'Plans de travail'],
  boiler: ['Calefón', 'Boiler', 'Chaudière'],
  entrance: ['Entrada', 'Hall', 'Entrée'],
  bathroom: ['Baño', 'Bath', 'Salle d’eau'],
  wc: ['WC', 'WC', 'WC'],
  balcony: ['Balcón', 'Balcony', 'Balcon'],
} satisfies Record<string, Phrase>

export type Group = keyof typeof rooms
export const fields: Record<Group, SurveyKey[]> = {
  'bedroom-1': ['largeWidth', 'largeDepth', 'largeHeight', 'largeFrameWidth', 'largeFrameHeight', 'largeClearWidth', 'largeClearHeight', 'largeSill', 'largeLeft', 'largeRight'],
  'bedroom-2': ['smallWidth', 'smallDepth', 'smallHeight', 'smallDoorWidth', 'smallDoorHeight', 'smallDoorRight', 'smallFrameWidth', 'smallFrameHeight', 'smallClearWidth', 'smallClearHeight', 'smallSill', 'smallLeft', 'smallRight', 'smallRadiatorWidth', 'smallRadiatorHeight', 'smallRadiatorBase', 'smallRadiatorDepth', 'smallRadiatorLeft'],
  closet: ['closetWidth', 'closetDepth', 'closetHeight', 'closetLeaf'],
  living: ['livingWidth', 'livingMinimum', 'livingDepth', 'livingHeight', 'livingRadiatorWidth', 'livingRadiatorHeight', 'livingRadiatorDepth', 'livingRadiatorTop'],
  kitchen: ['kitchenWidth', 'kitchenEffective', 'kitchenLength', 'kitchenHeight', 'kitchenFrameWidth', 'kitchenFrameHeight', 'kitchenSill', 'kitchenLeft', 'frameGap', 'facadeSpan'],
  counter: ['counterWindow', 'counterSink', 'counterCooktop', 'counterPrep', 'counterHeight', 'upperHeight', 'sinkWidth', 'sinkDepth', 'cooktopWidth', 'cooktopDepth'],
  boiler: ['boilerReturnLength', 'boilerReturnDepth', 'boilerClearance', 'boilerWidth', 'boilerHeight', 'boilerDepth', 'boilerSide', 'boilerSinkGap', 'boilerHead'],
  entrance: ['hallDepth'],
  bathroom: ['bathAisleWidth', 'bathAisleLength', 'showerClearance', 'showerWidth', 'showerDepth', 'showerStep',
    'vanityWidth', 'vanityDepth', 'bathDoorFrame', 'bathDoorLeaf'],
  wc: ['wcWidth', 'wcDepth', 'wcShortDepth', 'wcReturnWidth'],
  balcony: ['balconyFrameWidth', 'balconyFrameHeight', 'balconySill', 'balconySide', 'balconyHead', 'balconyWidth', 'balconyDepth'],
}

const width: Phrase = ['Ancho libre', 'Clear width', 'Largeur libre']
const depth: Phrase = ['Largo libre', 'Clear length', 'Longueur libre']
const height: Phrase = ['Piso a techo', 'Ceiling height', 'Hauteur sous plafond']
const frameW: Phrase = ['Ancho del marco', 'Frame width', 'Largeur du cadre']
const frameH: Phrase = ['Altura del marco', 'Frame height', 'Hauteur du cadre']
const sill: Phrase = ['Piso al marco', 'Sill height', 'Hauteur d’allège']
const left: Phrase = ['Pared izquierda al marco', 'Left offset', 'Mur gauche au cadre']
const right: Phrase = ['Marco a pared derecha', 'Right offset', 'Cadre au mur droit']
const radW: Phrase = ['Radiador · ancho', 'Radiator width', 'Largeur du radiateur']
const radH: Phrase = ['Radiador · alto', 'Radiator height', 'Hauteur du radiateur']

const clearW: Phrase = ['Abertura libre · ancho', 'Clear opening width', 'Largeur de passage']
const clearH: Phrase = ['Abertura libre · alto', 'Clear opening height', 'Hauteur de passage']
const labels: Record<SurveyKey, Phrase> = {
  largeClearWidth: clearW, largeClearHeight: clearH, smallClearWidth: clearW, smallClearHeight: clearH,
  largeWidth: width, largeDepth: depth, largeHeight: height, largeFrameWidth: frameW, largeFrameHeight: frameH, largeSill: sill, largeLeft: left, largeRight: right,
  smallWidth: width, smallDepth: depth, smallHeight: height, smallFrameWidth: frameW, smallFrameHeight: frameH, smallSill: sill, smallLeft: left, smallRight: right,
  smallDoorWidth: ['Paso libre · ancho', 'Door clearance width', 'Passage libre en largeur'],
  smallDoorHeight: ['Paso libre · alto', 'Door clearance height', 'Passage libre en hauteur'],
  smallDoorRight: ['Paso libre a pared derecha', 'Clear opening to right wall', 'Passage libre au mur droit'],
  smallRadiatorDepth: ['Radiador · pared al frente', 'Radiator · wall to front', 'Radiateur · du mur à la face'],
  smallRadiatorLeft: ['Pared izquierda a radiador', 'Left wall to radiator', 'Mur gauche au radiateur'],
  upperHeight: ['Alacena · alto', 'Wall cabinet height', 'Hauteur du placard suspendu'],
  smallRadiatorWidth: radW, smallRadiatorHeight: radH, smallRadiatorBase: ['Piso a la base del radiador', 'Radiator base above floor', 'Sol au bas du radiateur'],
  closetWidth: width, closetDepth: ['Fondo sin puerta', 'Depth without door', 'Profondeur hors porte'], closetHeight: height,
  closetLeaf: ['Ancho de hoja', 'Door leaf width', 'Largeur du vantail'],
  livingWidth: width, livingMinimum: ['Ancho mínimo', 'Minimum width', 'Largeur minimale'], livingDepth: depth, livingHeight: height,
  livingRadiatorWidth: radW, livingRadiatorHeight: radH, livingRadiatorDepth: ['Radiador · fondo', 'Radiator depth', 'Profondeur du radiateur'],
  livingRadiatorTop: ['Piso al borde superior', 'Floor to radiator top', 'Sol au haut du radiateur'],
  balconyFrameWidth: frameW, balconyFrameHeight: frameH, balconySill: sill, balconySide: right,
  balconyHead: ['Marco al techo', 'Frame to ceiling', 'Cadre au plafond'],
  kitchenWidth: width, kitchenLength: depth, kitchenHeight: height, kitchenEffective: ['Ancho efectivo', 'Effective width', 'Largeur utile'],
  kitchenFrameWidth: frameW, kitchenFrameHeight: frameH, kitchenSill: sill, kitchenLeft: left,
  frameGap: ['Entre marcos', 'Between frames', 'Entre les cadres'], facadeSpan: ['Tramo desde la pileta', 'Span from sink', 'Distance depuis l’évier'],
  counterWindow: ['Fondo bajo ventana', 'Depth below window', 'Profondeur sous fenêtre'],
  counterSink: ['Fondo en la pileta', 'Sink counter depth', 'Profondeur côté évier'],
  counterCooktop: ['Fondo en la placa', 'Hob counter depth', 'Profondeur côté cuisson'],
  counterPrep: ['Esquina interior a placa', 'Inside corner to hob', 'Angle intérieur à la plaque'],
  counterHeight: ['Altura de mesada', 'Counter height', 'Hauteur du plan'],
  sinkWidth: ['Pileta y escurridor · ancho', 'Sink and drainer width', 'Largeur évier et égouttoir'],
  sinkDepth: ['Pileta · fondo', 'Sink depth', 'Profondeur de l’évier'],
  cooktopWidth: ['Placa · ancho', 'Hob width', 'Largeur de la plaque'],
  cooktopDepth: ['Placa · fondo', 'Hob depth', 'Profondeur de la plaque'],
  boilerWidth: ['Ancho', 'Width', 'Largeur'], boilerHeight: ['Alto', 'Height', 'Hauteur'], boilerDepth: ['Fondo', 'Depth', 'Profondeur'],
  boilerReturnLength: ['Saliente · largo', 'Wall projection length', 'Longueur de la saillie'],
  boilerReturnDepth: ['Saliente · fondo', 'Wall projection depth', 'Profondeur de la saillie'],
  boilerClearance: ['Mesada a base del calefón', 'Worktop to boiler base', 'Du plan au bas de la chaudière'],
  boilerSinkGap: ['Calefón a borde de bacha', 'Boiler to sink edge', 'Chaudière au bord de l’évier'],
  boilerSide: ['Distancia lateral', 'Side gap', 'Écart latéral'], boilerHead: ['Hasta el techo', 'Gap to ceiling', 'Écart au plafond'],
  hallDepth: depth, wcWidth: width, wcDepth: depth, balconyWidth: width, balconyDepth: ['Fondo del balcón', 'Balcony depth', 'Profondeur du balcon'],
  bathAisleWidth: ['Paso frente a la mesada', 'Clearance at vanity', 'Passage devant la vasque'],
  bathAisleLength: ['Largo del paso', 'Aisle length', 'Longueur du passage'],
  showerClearance: ['Paso frente a la ducha', 'Clearance at shower', 'Passage devant la douche'],
  showerWidth: ['Ducha · frente', 'Shower width', 'Largeur de douche'],
  showerDepth: ['Ducha · fondo', 'Shower depth', 'Profondeur de douche'],
  showerStep: ['Escalón de ducha', 'Shower step height', 'Hauteur de marche'],
  vanityWidth: ['Mesada · frente total', 'Full vanity width', 'Largeur totale du plan vasque'],
  vanityDepth: ['Mesada · fondo', 'Vanity depth', 'Profondeur du plan vasque'],
  bathDoorFrame: ['Puerta con marco', 'Door including trim', 'Porte avec cadre'],
  bathDoorLeaf: ['Hoja de puerta', 'Door leaf width', 'Largeur du vantail'],
  wcShortDepth: ['Fondo hasta el saliente', 'Depth to return', 'Profondeur devant le décroché'],
  wcReturnWidth: ['Ancho del saliente', 'Return width', 'Largeur du décroché'],
}
export const fieldName = (key: SurveyKey, locale: Locale) => labels[key][index[locale]]
export const roomName = (key: Group, locale: Locale) => rooms[key][index[locale]]

export function surveyCopy(locale: Locale) {
  const t = (...phrase: Phrase) => phrase[index[locale]]
  return {
    returnLabel: t('Saliente', 'Projection', 'Saillie'),
    boilerStack: t('Altura junto al calefón', 'Height at boiler', 'Hauteur à la chaudière'),
    overhead: t('Planta', 'Plan', 'Plan'),
    front: t('Frente', 'Elevation', 'Élévation'),
    counterTop: t('Mesada', 'Worktop', 'Plan de travail'),
    backToPlan: t('Plano general', 'Apartment plan', 'Plan général'),
    elevationNote: t('La separación vertical va de la mesada a la base del calefón. Los caños quedan por debajo.',
      'The vertical clearance runs from the worktop to the bottom of the boiler casing, above the pipes.',
      'La hauteur se mesure du plan de travail au bas de la chaudière, au-dessus des tuyaux.'),
    sinkLabel: t('Bacha', 'Sink', 'Évier'),
    hobLabel: t('Placa', 'Hob', 'Plaque'),
    kitchenNote: t('Vista desde el living. El trazo punteado indica el calefón sobre la mesada.',
      'View from the living room. The dashed outline marks the wall-mounted boiler.',
      'Vue depuis le séjour. Les pointillés indiquent la chaudière murale.'),
    projections: t('Salientes', 'Projections', 'Saillies'),
    projectionHelp: t('Medí desde la izquierda en paredes horizontales o desde arriba en las verticales. Sin pared, largo y distancia, el saliente queda pendiente. Los de techo requieren también el alto.', 'Measure from the left on horizontal walls or from the top on vertical walls. A projection needs a side, length and offset. A ceiling projection also needs a height.', 'Mesurez depuis la gauche sur les murs horizontaux ou le haut sur les murs verticaux. Précisez le côté, la longueur et la distance. Pour une saillie au plafond, indiquez aussi la hauteur.'),
    side: t('Pared', 'Wall', 'Mur'), top: t('Arriba', 'Top', 'Haut'), bottom: t('Abajo', 'Bottom', 'Bas'),
    left: t('Izquierda', 'Left', 'Gauche'), right: t('Derecha', 'Right', 'Droite'),
    offset: t('Desde la esquina', 'From corner', 'Depuis l’angle'), length: t('Largo', 'Length', 'Longueur'), depth: t('Fondo', 'Depth', 'Profondeur'),
    height: t('Alto', 'Height', 'Hauteur'), floor: t('Desde el piso', 'From floor', 'Depuis le sol'), ceiling: t('Desde el techo', 'From ceiling', 'Depuis le plafond'),
    unknown: t('Sin ubicar', 'Not located', 'Non située'), placed: t('En el plano', 'On plan', 'Sur le plan'),
    wholeHeight: t('Hasta el techo', 'Full height', 'Pleine hauteur'),
    check: t('Registrar visita', 'Record visit', 'Noter la visite'), reopen: t('Volver a verificar', 'Reopen', 'Rouvrir'),
    checkHint: t('Anotá la medida y los dos puntos que usaste. Para modificar el modelo, aplicá la cota en Medidas.', 'Record both end points and the reading. Apply the span in Measurements to change the model.', 'Notez les deux points et la mesure. Modifiez la cote dans Mesures pour actualiser le modèle.'),
    checkPlaceholder: t('Medida y referencia', 'Reading and reference', 'Mesure et repère'),
    title: t('Plano y medidas', 'Plan and measurements', 'Plan et mesures'),
    draft: t('Hay datos sin aplicar en Plano y medidas.', 'There are unapplied entries in Plan and measurements.', 'Des saisies restent à appliquer dans Plan et mesures.'),
    applyHint: t('Aplicá las medidas y después guardá los cambios del proyecto.', 'Apply the measurements, then save the project changes.', 'Appliquez les mesures, puis enregistrez le projet.'),
    reference: t('Demo amueblada · proporciones ilustrativas', 'Furnished example · illustrative proportions', 'Démo meublée · proportions indicatives'),
    start: t('Empezar a medir', 'Start measuring', 'Commencer les mesures'),
    starterTitle: t('Mi relevamiento', 'My survey', 'Mon relevé'),
    starterSource: t('Referencia de la demo. Verificar en la vivienda.', 'Example dimension. Check on site.', 'Cote de la démo. À vérifier sur place.'),
    spans: t('cotas', 'dimensions', 'cotes'),
    startError: t('No se pudo preparar el plano para medir.', 'The floor plan could not be prepared.', 'Impossible de préparer le plan.'),
    confirm: t('Confirmar cota', 'Confirm reading', 'Confirmer la cote'),
    confirmed: t('Confirmada', 'Confirmed', 'Confirmée'),
    import: t('Cargar medidas', 'Load measurements', 'Charger les mesures'),
    export: t('Descargar medidas', 'Download measurements', 'Télécharger les mesures'),
    review: t('Controles', 'Cross-checks', 'Vérifications'), log: t('Registro', 'Survey log', 'Relevés'),
    records: t('registros', 'entries', 'relevés'), open: t('A verificar', 'To verify', 'À vérifier'),
    source: t('Fuente', 'Source', 'Source'), group: t('Sector', 'Area', 'Zone'),
    dimensions: t('Medidas en cm', 'Measurements in cm', 'Mesures en cm'),
    fittedNote: t('Elegí un ambiente para editar sus cotas. El paso se mide desde el frente de la mesada o de la ducha.',
      'Select a room to edit its spans. Aisle widths start at the front of the vanity or shower.',
      'Choisissez une pièce pour modifier ses cotes. Le passage se mesure depuis le bord du plan vasque ou de la douche.'),
    note: t('Tocá un ambiente para editar sus cotas. El baño se calcula con los ambientes vecinos.', 'Select a room to edit its spans. Bathroom dimensions follow adjacent rooms.', 'Sélectionnez une pièce pour modifier ses cotes. La salle d’eau dépend des pièces voisines.'),
    qualifier: t('≈ estimación o cálculo', '≈ estimated or calculated', '≈ estimation ou calcul'),
    measured: t('Medida', 'Measured', 'Mesurée'), provisional: t('Estimada', 'Estimate', 'Estimée'), derived: t('Calculada', 'Calculated', 'Calculée'),
    corrected: t('Corregida', 'Corrected', 'Corrigée'), apply: t('Aplicar medidas', 'Apply measurements', 'Appliquer les mesures'),
    discard: t('Descartar', 'Discard', 'Annuler'), changes: t('cambios', 'changes', 'modifications'),
    invalid: t('Revisá las cotas. El modelo no admite esta combinación.', 'Check the dimensions. They do not fit this model.', 'Vérifiez les cotes. Cette combinaison est incompatible avec le modèle.'),
    fileError: t('Se necesita un relevamiento T3 v1 en centímetros, en formato JSON.', 'Choose a T3 v1 survey JSON file in centimetres.', 'Choisissez un relevé T3 v1 au format JSON en centimètres.'),
    search: t('Buscar medida o nota', 'Search readings or notes', 'Rechercher une mesure ou une note'),
    above: t('Altura del ventanal', 'Balcony opening height', 'Hauteur de la baie'),
    facade: t('Tramo de fachada', 'Facade span', 'Longueur de façade'), model: t('Fachada en el modelo', 'Modelled facade', 'Façade modélisée'),
    verify: t('Las diferencias quedan abiertas. No repartimos centímetros entre tramos.', 'Differences stay open. No spans are stretched to compensate.', 'Les écarts restent visibles. Aucune cote n’est étirée pour compenser.'),
    aisle: t('Paso entre mesadas', 'Counter aisle', 'Passage entre plans'), effective: t('Con el ancho efectivo', 'At effective width', 'Avec la largeur utile'),
    sink: t('Margen para la pileta bajo ventana', 'Sink depth margin below window', 'Marge pour l’évier sous la fenêtre'),
    recess: t('Ancho del hueco de la bacha', 'Sink recess width', 'Largeur de la niche de l’évier'),
    ledge: t('Mesada frente al saliente', 'Counter in front of projection', 'Plan devant la saillie'),
    margin: t('Bacha a saliente', 'Sink to wall projection', 'Évier à la saillie'),
    kitchenLimits: t('Cotas calculadas hasta las caras del muro, sin descontar el revestimiento.',
      'Calculated to the wall faces before the backsplash.', 'Cotes calculées jusqu’aux murs, hors crédence.'),
    projection: t('Saliente del living', 'Living room projection', 'Saillie du séjour'),
    fridge: t('Entre heladera y mesada', 'Fridge to worktop', 'Réfrigérateur au plan de travail'),
    fridgeNote: t('Estimación con la heladera del modelo cerrada. Cambia si la movés.', 'Estimate with the model fridge closed. It changes when moved.', 'Estimation avec le réfrigérateur fermé. Elle dépend de son emplacement.'),
    areas: t('Superficies', 'Areas', 'Surfaces'),
    modelArea: t('Rectángulo', 'Rectangle', 'Rectangle'),
    declaredArea: t('Plano inicial', 'Original plan', 'Plan initial'),
    areaNote: t('Medidas libres antes de descontar salientes. Se excluyen los ambientes en L.', 'Clear rectangular spans before deducting projections. L-shaped rooms are excluded.', 'Dimensions intérieures avant déduction des saillies. Pièces en L exclues.'),
    limits: t('Paso antes de electrodomésticos y tiradores. Falta ubicar los salientes y confirmar muros, puertas y desagües.', 'Aisle before appliances and handles. Projections, walls, doors and drains still need checking.', 'Passage hors appareils et poignées. Vérifier les saillies, les murs, les portes et les évacuations.'),
    noResults: t('Sin coincidencias', 'No results', 'Aucun résultat'),
    pending: t('Pendiente', 'Pending', 'En attente'), history: t('Correcciones', 'Corrections', 'Corrections'),
    bathAisle: t('Paso', 'Aisle', 'Passage'),
  }
}
