import publicDemo from './public-assets.ts'

export default {
  publicDemo,
  edit: {
    name: 'Nombre del objeto', rename: 'Editar nombre', saveName: 'Guardar nombre', cancel: 'Cancelar', save: 'Guardar',
    editDetails: 'Editar detalles', description: 'Descripción', comments: 'Comentarios', private: 'Solo vos podés ver estos comentarios.',
    addComment: 'Agregar comentario', emptyDescription: 'Agregar descripción', export: 'Exportar',
    required: 'Escribí un nombre para el objeto.', failed: 'No se pudo guardar. Volvé a intentarlo.', saved: 'Cambios guardados.',
    conflict: 'Esta ficha cambió en otra ventana. Cancelá para ver los cambios antes de volver a editar.',
    orientation: 'Orientación', defaultOrientation: 'Orientación predeterminada', resetOrientation: 'Restablecer orientación',
    upright: 'De pie', flat: 'Acostado', side: 'De costado', inverted: 'Al revés', angle: 'Giro en el eje {{axis}} (grados)',
    configurations: '{{count}} modos',
    mode: 'Modo', cycle: 'En el recorrido, apuntá al sillón y presioná E para cambiar de modo.',
    switchMode: 'Cambiar a {{mode}}',
    modes: { vertical: 'Vertical', horizontal: 'Horizontal', sofa: 'Sofá', lounge: 'Frente a frente', double: 'Cama doble', single: 'Cama individual' },
  },
  selection: { jobLoading: 'Cargando el trabajo solicitado…', assetLoading: 'Cargando el objeto solicitado…', jobMissing: 'El trabajo solicitado no existe o no tenés acceso.', assetMissing: 'El objeto solicitado no existe o no tenés acceso.', unavailable: 'No pudimos abrir el elemento solicitado. Volvé a intentarlo.', recent: 'Mostrar los más recientes' },
  workshop: {
    generation: 'Generación 3D', refresh: 'Actualizar estado',
    blocked: 'Consultá la disponibilidad en Configuración.', details: 'Detalles', dimensions: 'Medidas', photos: 'Fotos',
    library: 'Biblioteca', activity: 'Actividad', search: 'Buscar objetos', clear: 'Borrar búsqueda',
    closeSearch: 'Cerrar búsqueda', noResults: 'No encontramos objetos con ese nombre.', back: 'Volver a la biblioteca',
    history: 'Historial de creaciones', showAll: 'Ver todos los objetos', incomplete: 'Completá las tres medidas o dejalas vacías.',
    upload: 'Elegí fotos o arrastralas acá', fileTypes: 'Hasta 4 imágenes PNG, JPEG o WebP de 5 MB cada una.',
  },
  views: { label: 'Vistas del modelo', compare: 'Vista para comparar', overview: 'General', front: 'Frente', side: 'Perfil', top: 'Desde arriba', detail: 'Detalle' },
  provider: {
    authentication: 'El taller no pudo validar la clave de OpenAI. Pedile al administrador que revise los permisos.',
    expired: 'La clave de OpenAI del taller venció. El administrador debe renovarla.',
    model: 'El modelo elegido no está disponible para el proyecto de OpenAI. Contactá al administrador.',
    billing: 'El proyecto de OpenAI agotó su saldo o alcanzó su límite de gasto. Tus créditos de T3 son independientes.',
    rate_limit: 'OpenAI alcanzó su límite temporal de solicitudes. Reintentá en un minuto.',
    connection: 'No pudimos conectar el taller con OpenAI. Reintentá en un momento.',
  },
  connection: { unavailable: 'Generación no disponible', generationDisabled: 'La generación está deshabilitada para esta cuenta. Podés consultar tu biblioteca y usarla en tus proyectos.', checking: 'Conectando al taller…', online: 'Taller conectado', offline: 'Taller desconectado', reconnect: 'Volver a conectar', offlineHelp: 'El servicio del taller no responde. Reintentá más tarde; si el problema sigue, contactá al administrador.', login: 'El servicio de IA no está disponible. Pedile al administrador que revise la configuración.', blender: 'El servicio de modelado 3D no está disponible. Contactá al administrador para que revise el taller.' },
  form: {
    sourcePlaceholder: 'Enlace o foto', clearLink: 'Quitar enlace', invalidLinkWithPhotos: 'Usá un enlace público o quitalo para crear el objeto solo con fotos.',
    missingSource: 'Pegá el enlace del producto o adjuntá al menos una foto.', measured: 'Medidas del objeto adjuntas.',
    title: 'Crear un objeto', url: 'Enlace del producto', urlPlaceholder: 'Enlace (opcional)', invalidUrl: 'Usá un enlace público http o https, sin credenciales ni puertos especiales.', notes: 'Detalles y preferencias', notesPlaceholder: 'Color, material, variante del producto o detalles que querés conservar…', dimensions: 'Medidas conocidas (opcional)', width: 'Ancho', height: 'Alto', depth: 'Fondo', submit: 'Crear objeto 3D', sending: 'Enviando…', footnote: 'La generación usa OpenAI y consume créditos de tu cuenta. Los archivos se generan en el servidor y se guardan en tu biblioteca privada.', invalidDimensions: 'Completá ancho, alto y fondo con valores entre {{min}} y {{max}}.', created: 'Solicitud recibida. Seguí la generación en el panel de actividad.', requestFailed: 'No pudimos completar la solicitud. Volvé a intentarlo.',
  },
  jobs: {
    title: 'Actividad del taller', empty: 'Tus próximas creaciones aparecerán acá.', cancel: 'Cancelar', retry: 'Reintentar', answer: 'Completar información', answerLabel: 'Tu respuesta', answerPlaceholder: 'Aclaraciones, medidas o detalles del producto…', continue: 'Continuar generación', view: 'Ver objeto', queued: 'En cola', analyzing: 'Estudiando el producto', needs_input: 'Necesita tu respuesta', generating: 'Modelando en Blender', completed: 'Objeto generado', failed: 'No se pudo generar', cancelled: 'Cancelado', busy: 'Actualizando…', questions: 'Antes de continuar', untitled: 'Nuevo objeto',
  },
  activity: {
    title: 'Generación en vivo', history: 'Creación seleccionada', newObject: 'Nuevo objeto', view: 'Ver actividad', intro: 'Acá vas a seguir cada paso: las fuentes consultadas, el modelo preparado y la generación en Blender. Creá un objeto para empezar.', phases: 'Etapas de generación', elapsed: 'Tiempo desde la solicitud', events: 'Registro de actividad', attempt_one: 'Intento {{count}}', attempt_other: 'Intento {{count}}', details: 'Ver detalles', loading: 'Cargando la actividad…', waiting: 'Esperando la primera actividad registrada…', noHistory: 'Esta creación es anterior al registro de actividad. Su historial detallado no está disponible.', unavailable: 'No pudimos cargar la actividad. Vamos a volver a conectarnos.', reconnecting: 'Sin conexión con la actividad. Reintentando…', observed: 'Acciones y resultados registrados durante la generación.', follow: 'Seguir lo último',
    connection: { connecting: 'Conectando…', live: 'En vivo', polling: 'Actualizando periódicamente', offline: 'Sin conexión', history: 'Historial guardado' },
    steps: { product: 'Producto', model: 'Modelo', render: 'Render', validate: 'Validación', ready: 'Listo' },
    kinds: { queued: 'En cola', analysis: 'Análisis del producto', search: 'Búsqueda', source: 'Fuente consultada', reference: 'Referencia visual', review: 'Revisión visual', revision: 'Corrección del modelo', plan: 'Plan del objeto', question: 'Necesita tu respuesta', answer: 'Respuesta recibida', modeling: 'Modelado', render: 'Render', validation: 'Validación', complete: 'Objeto guardado', error: 'Error', cancelled: 'Cancelado', retry: 'Nuevo intento' },
  },
  references: {
    attached: 'Fotos de referencia adjuntas.',
    title: 'Fotos de referencia (opcional)', help: 'Hasta 4 fotos PNG, JPEG o WebP, de hasta 5 MB cada una. Mostrá el frente, el lateral y los detalles que querés conservar.', tooMany: 'Podés adjuntar hasta 4 fotos por solicitud.', invalid: 'Elegí fotos PNG, JPEG o WebP de hasta 5 MB cada una.', failed: 'No pudimos subir la foto. Volvé a intentarlo.', uploading: 'Subiendo fotos…', remove: 'Quitar {{name}}', compare: 'Referencia y resultado', original: 'Foto de referencia', generated: 'Render generado', photo_one: 'Foto {{count}}', photo_other: 'Foto {{count}}', none: 'Todavía no hay fotos guardadas para comparar. Adjuntalas abajo para orientar la próxima versión.', unavailable: 'No pudimos cargar las fotos de referencia.', someUnavailable: 'Algunas fotos de referencia no están disponibles.', loading: 'Cargando fotos de referencia…',
  },
  revision: {
    title: 'Mejorar el parecido', help: 'Contá qué no coincide con el producto. Vamos a generar una nueva versión a partir de este modelo, tus indicaciones y las fotos disponibles.', feedback: '¿Qué hay que corregir?', placeholder: 'El respaldo debería ser más redondeado; el asiento está demasiado alto; falta la textura de la tela…', submit: 'Crear versión mejorada', created: 'Corrección recibida. Podés seguir la nueva versión en el panel de actividad.', version_one: 'Versión {{count}}', version_other: 'Versión {{count}}', versions_one: '{{count}} versión', versions_other: '{{count}} versiones', history: 'Historial de versiones', previous: 'Ver versión anterior', review: 'Revisión visual automática', iterations_one: '{{count}} iteración registrada', iterations_other: '{{count}} iteraciones registradas', reviewLimit: 'La revisión automática orienta las correcciones; el resultado sigue siendo un borrador para que vos lo evalúes.', verdict: { accept: 'Comparación visual aceptada', revise: 'Quedan diferencias por corregir', needs_input: 'Falta información visual' },
  },
  library: {
    openStorage: 'Abrir arcón', closeStorage: 'Cerrar arcón',
    openDrawers: 'Abrir cajones', closeDrawers: 'Cerrar cajones',
    bedView: 'Vista de la cama', dressedBed: 'Vestida', mattress: 'Colchón', slats: 'Somier',
    openDrawer: 'Abrir cajón', closeDrawer: 'Cerrar cajón',
    closeUp: 'Ver de cerca', overview: 'Vista general',
    exitPreview: 'Salir de la vista previa',
    title: 'Tu biblioteca', count_one: '{{count}} objeto', count_other: '{{count}} objetos', emptyTitle: 'Empezá con un enlace o una foto', emptyDescription: 'Los modelos generados, sus medidas y archivos quedarán guardados en la biblioteca privada de tu cuenta.', select: 'Revisar {{label}}', draft: 'Borrador visual', draftHelp: 'Revisá la forma y los materiales antes de usarlo. Las medidas exteriores se validan al generar el modelo.', dimensions: 'Ancho × alto × fondo', measurements: 'Origen de las medidas', estimated: 'Estimadas', 'user-supplied': 'Aportadas por vos', 'manufacturer-specified': 'Ficha del fabricante', source: 'Ver producto original', evidence: 'Datos del producto', warnings: 'Detalles a revisar', preview: 'Imagen', model: 'Explorar en 3D', loading: 'Cargando modelo…', noWebGL: 'La vista 3D necesita WebGL 2. Podés revisar la imagen o descargar el modelo.', modelFailed: 'No pudimos abrir la vista 3D. La imagen y las descargas siguen disponibles.', drag: 'Arrastrá para girar · Deslizá para acercar', downloads: 'Descargar archivos', glb: 'Modelo GLB', blend: 'Fuente Blender', manifest: 'Ficha técnica', selected: 'Objeto seleccionado',
  },
} as const
