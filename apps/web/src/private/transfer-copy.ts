const en = {
  upload: 'T3 removes GPS and EXIF metadata on upload. Crop visible addresses and personal details first. People with access can still see the file name and the picture.',
  asset: 'Generating or retrying sends the link, notes, images and renders to OpenAI to model and review the object. Product links may be opened.',
  foundation: 'Generating or replying sends plans, measurements, address and chat to OpenAI to reconstruct the property. Building research may also send the location to public mapping services.',
  project: 'OpenAI receives the name, description, dimensions and coordinates to propose a layout. T3 keeps the generation request for up to 30 days after completion.',
}
const es: typeof en = {
  upload: 'T3 elimina los metadatos GPS y EXIF al subir la imagen. Recortá antes las direcciones y los datos personales visibles. Quien tenga acceso podrá ver el nombre del archivo y la imagen.',
  asset: 'Al generar o reintentar, OpenAI recibe el enlace, las notas, las fotos y los renders para modelar y revisar el objeto. Se pueden consultar los enlaces de producto.',
  foundation: 'Al generar o responder, OpenAI recibe planos, medidas, dirección y conversación para reconstruir la propiedad. Para investigar el edificio también podemos consultar la ubicación en servicios cartográficos públicos.',
  project: 'OpenAI recibe el nombre, la descripción, las medidas y las coordenadas para proponer una distribución. T3 conserva la solicitud hasta 30 días después de finalizar.',
}
const fr: typeof en = {
  upload: 'T3 retire les métadonnées GPS et EXIF lors de l’importation. Masquez d’abord les adresses et données personnelles visibles. Les personnes autorisées voient le nom du fichier et l’image.',
  asset: 'La génération et les nouvelles tentatives envoient le lien, les notes, les photos et les rendus à OpenAI pour modéliser et vérifier l’objet. Les liens produit peuvent être consultés.',
  foundation: 'La génération et les réponses envoient les plans, les mesures, l’adresse et la conversation à OpenAI pour reconstruire le bien. La recherche sur le bâtiment peut aussi envoyer sa localisation aux services cartographiques publics.',
  project: 'OpenAI reçoit le nom, la description, les dimensions et les coordonnées pour proposer un agencement. T3 conserve la demande au plus 30 jours après la fin du traitement.',
}
export const transferCopy = (language?: string) => language?.startsWith('es') ? es : language?.startsWith('fr') ? fr : en
