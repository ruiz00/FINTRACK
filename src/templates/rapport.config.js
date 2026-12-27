export const RAPPORT_CONFIG = {
  image: 'rapport.png',
  logo: { x: 56, y: 88, largeur: 126, hauteur: 126, fond: '#ffffff', marge: 0 }, largeur: 832, hauteur: 1176,
  positions: {
    nom_association: { x: 207, y: 121, size: 18, font: 'bold', max: 265 },
    adresse: { x: 207, y: 152, size: 12, max: 265 },
    coordonnees: { x: 207, y: 184, size: 12, max: 265 },
    titre_rapport: { x: 416, y: 265, size: 22, font: 'bold', align: 'center' },
    filtres: { x: 416, y: 317, size: 13, align: 'center', max: 700 },
    periode: { x: 662, y: 368, size: 9, max: 112 },
    date_generation: { x: 100, y: 415, size: 11 },
    entete_tableau: { y: 478 },
    zone_tableau: { x: 59, y: 491, largeur: 714, hauteur: 451, ligne: 32.2 },
    colonnes: [['Référence', 66, 90], ['Date', 166, 60], ['Catégorie', 234, 80], ['Libellé', 322, 170], ['Nom', 500, 128], ['Montant', 766, 125, 'right']],
    label_recettes: { x: 236, y: 975, size: 12 }, total_recettes: { x: 762, y: 980, size: 14, font: 'bold', align: 'right' },
    label_depenses: { x: 236, y: 1018, size: 12 }, total_depenses: { x: 762, y: 1022, size: 14, font: 'bold', align: 'right' },
    label_solde: { x: 236, y: 1060, size: 12 }, solde: { x: 762, y: 1065, size: 15, font: 'bold', align: 'right', color: '#1b7f3a' },
    page_numero: { x: 433, y: 1144, size: 11, align: 'center' }
  }
};
