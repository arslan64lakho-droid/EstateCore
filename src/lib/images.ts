export const ESTATE_IMAGES = {
  khiApartment: '/src/assets/images/khi_apartment_luxury_1797759705210.jpg',
  lhrVilla: '/src/assets/images/lhr_villa_modern_1797759705345.jpg',
  isbOffice: '/src/assets/images/isb_corporate_tower_1797759705681.jpg',
  rwpRetail: '/src/assets/images/rwp_retail_arcade_1797759705849.jpg',
  fsdWarehouse: '/src/assets/images/fsd_industrial_warehouse_1797759705524.jpg',
  modernLounge: '/src/assets/images/pk_modern_lounge_1797761706665.jpg',
  spanishVilla: '/src/assets/images/pk_spanish_villa_1797761709495.jpg',
  penthouseBedroom: '/src/assets/images/pk_penthouse_bedroom_1797761708297.jpg',
  luxuryKitchen: '/src/assets/images/pk_luxury_kitchen_1797761709833.jpg',
  commercialPlaza: '/src/assets/images/pk_commercial_plaza_1797761725350.jpg',
  margallaHouse: '/src/assets/images/pk_margalla_house_1797761724489.jpg',
  apartmentTower: '/src/assets/images/pk_apartment_tower_1797761724473.jpg',
  residentialPlot: '/src/assets/images/pk_residential_plot_1797761725291.jpg',
  officeInterior: '/src/assets/images/pk_office_interior_1797761739654.jpg',
  showroomAtrium: '/src/assets/images/pk_showroom_atrium_1797761740368.jpg',
  rooftopTerrace: '/src/assets/images/pk_rooftop_terrace_1797761739722.jpg',
  courtyardEstate: '/src/assets/images/pk_courtyard_estate_1797761741467.jpg',
  ownerAvatar: '/src/assets/images/owner_muhammad_rizwan_1797759704233.jpg',
} as const;

export const PROPERTY_GALLERY_BY_CATEGORY = {
  APARTMENT: [
    ESTATE_IMAGES.khiApartment,
    ESTATE_IMAGES.apartmentTower,
    ESTATE_IMAGES.penthouseBedroom,
    ESTATE_IMAGES.modernLounge,
    ESTATE_IMAGES.rooftopTerrace,
    ESTATE_IMAGES.luxuryKitchen,
  ],
  HOUSE: [
    ESTATE_IMAGES.lhrVilla,
    ESTATE_IMAGES.spanishVilla,
    ESTATE_IMAGES.margallaHouse,
    ESTATE_IMAGES.courtyardEstate,
    ESTATE_IMAGES.modernLounge,
    ESTATE_IMAGES.luxuryKitchen,
  ],
  COMMERCIAL: [
    ESTATE_IMAGES.isbOffice,
    ESTATE_IMAGES.commercialPlaza,
    ESTATE_IMAGES.officeInterior,
  ],
  RETAIL: [
    ESTATE_IMAGES.rwpRetail,
    ESTATE_IMAGES.showroomAtrium,
    ESTATE_IMAGES.commercialPlaza,
  ],
  SHOWROOM: [
    ESTATE_IMAGES.showroomAtrium,
    ESTATE_IMAGES.rwpRetail,
    ESTATE_IMAGES.commercialPlaza,
  ],
  WAREHOUSE: [
    ESTATE_IMAGES.fsdWarehouse,
    ESTATE_IMAGES.commercialPlaza,
  ],
  PLOT: [
    ESTATE_IMAGES.residentialPlot,
    ESTATE_IMAGES.margallaHouse,
    ESTATE_IMAGES.courtyardEstate,
  ],
} as const;
