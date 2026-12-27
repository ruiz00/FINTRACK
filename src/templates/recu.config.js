// Pixels depuis le coin supérieur gauche ; y = ligne de base du texte. Relevé visuel : à ajuster au besoin.
export const RECU_CONFIG = {
  image: 'recu.png',
  // Cadre du logo : le fond masque le dessin d'origine
  logo: { x: 46, y: 72, largeur: 196, hauteur: 196, fond: '#f9faf5', marge: 6 }, largeur: 832, hauteur: 1176,
  positions: {
    nom_association: { x: 476, y: 126, size: 22, font: 'bold', align: 'center', max: 390 },
    adresse: { x: 476, y: 174, size: 15, align: 'center', max: 390 },
    coordonnees: { x: 476, y: 221, size: 15, align: 'center', max: 390 },
    numero_recu: { x: 678, y: 379, size: 11, font: 'bold', max: 96 },
    destinataire_nom: { x: 54, y: 563, size: 17, font: 'bold', max: 320, prefixe: 'Reçu de : ' },
    destinataire_contact: { x: 54, y: 619, size: 15, max: 320, prefixe: 'Contact : ' },
    objet: { x: 54, y: 667, size: 15, max: 320, prefixe: 'Objet : ' },
    categorie: { x: 54, y: 715, size: 15, max: 320, prefixe: 'Catégorie : ' },
    montant: { x: 651, y: 641, size: 17, font: 'bold', align: 'center', color: '#1b7f3a', max: 188 },
    mode_paiement: { x: 54, y: 1005, size: 14, max: 290, prefixe: 'Mode : ' },
    date: { x: 54, y: 1052, size: 14, max: 290, prefixe: 'Date : ' }
  }
};
