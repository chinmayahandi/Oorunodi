export interface CategoryExperienceConfig {
  slug: string;
  subtypes: string[];
  extraFilterField?: {
    param: "capacity" | "difficulty" | "language";
    label: string;
    options: Array<{ value: string; label: string }>;
  };
  detailLabels: Record<string, string>;
}

export const CATEGORY_EXPERIENCE_MAP: Record<string, CategoryExperienceConfig> = {
  accommodation: {
    slug: "accommodation",
    subtypes: ["Homestays", "Farm Stays", "Guesthouses", "Eco-Resorts"],
    extraFilterField: {
      param: "capacity",
      label: "Min Guest Capacity",
      options: [
        { value: "2", label: "2+ Guests" },
        { value: "4", label: "4+ Guests" },
        { value: "6", label: "6+ Guests" },
      ],
    },
    detailLabels: {
      stay_type: "Stay Type",
      max_guests: "Max Guests",
      bedrooms: "Bedrooms",
      check_in_time: "Check-in Time",
      check_out_time: "Check-out Time",
      breakfast_included: "Breakfast Included",
    },
  },
  "tourist-guides": {
    slug: "tourist-guides",
    subtypes: ["Local Guides", "Heritage Guides", "Nature Guides", "Historical Tour Guides"],
    extraFilterField: {
      param: "language",
      label: "Guide Language",
      options: [
        { value: "en", label: "English" },
        { value: "kn", label: "Kannada" },
        { value: "hi", label: "Hindi" },
      ],
    },
    detailLabels: {
      languages_spoken: "Languages Spoken",
      specialization: "Specialization",
      years_experience: "Years Experience",
      max_group_size: "Max Group Size",
      certification_ref: "Certification Reference",
    },
  },
  "cultural-activities": {
    slug: "cultural-activities",
    subtypes: [
      "Traditional Performances",
      "Festivals",
      "Heritage Experiences",
      "Cultural Workshops",
    ],
    detailLabels: {
      art_form: "Art Form",
      duration_minutes: "Duration (Minutes)",
      schedule_notes: "Schedule",
      indoor_venue: "Indoor Venue",
    },
  },
  "local-food": {
    slug: "local-food",
    subtypes: [
      "Traditional Restaurants",
      "Local Food Experiences",
      "Home-Cooked Meals",
      "Cooking Workshops",
    ],
    detailLabels: {
      cuisine_style: "Cuisine Style",
      dietary_options: "Dietary Options",
      seating_capacity: "Seating Capacity",
      fssai_declared: "FSSAI Declared",
    },
  },
  "adventure-tourism": {
    slug: "adventure-tourism",
    subtypes: ["Trekking", "Camping", "Boating", "Nature Walks"],
    extraFilterField: {
      param: "difficulty",
      label: "Difficulty Level",
      options: [
        { value: "easy", label: "Easy" },
        { value: "moderate", label: "Moderate" },
        { value: "challenging", label: "Challenging" },
      ],
    },
    detailLabels: {
      activity_type: "Activity Type",
      difficulty_level: "Difficulty Level",
      min_age_years: "Minimum Age (Years)",
      safety_gear_included: "Safety Gear Included",
    },
  },
  transportation: {
    slug: "transportation",
    subtypes: ["Local Taxis", "Car Rentals", "Bike Rentals", "Sightseeing Vehicles"],
    extraFilterField: {
      param: "capacity",
      label: "Min Seating Capacity",
      options: [
        { value: "2", label: "2+ Seats" },
        { value: "4", label: "4+ Seats" },
        { value: "7", label: "7+ Seats" },
      ],
    },
    detailLabels: {
      vehicle_type: "Vehicle Type",
      passenger_capacity: "Seating Capacity",
      air_conditioned: "Air Conditioned",
      service_radius_km: "Service Radius (km)",
    },
  },
  handicrafts: {
    slug: "handicrafts",
    subtypes: [
      "Traditional Products",
      "Local Souvenirs",
      "Handicraft Businesses",
      "Artisan Workshops",
    ],
    detailLabels: {
      craft_tradition: "Craft Tradition",
      origin_region: "Origin Region",
      gi_tagged: "GI Tagged",
      workshop_available: "Artisan Workshop Available",
    },
  },
  "rural-tourism": {
    slug: "rural-tourism",
    subtypes: [
      "Village Tours",
      "Farm Visits",
      "Coffee Plantation Tours",
      "Agricultural Experiences",
    ],
    detailLabels: {
      experience_type: "Experience Type",
      village_host_name: "Village Host",
      seasonal_availability: "Seasonal Availability",
      meals_included: "Meals Included",
    },
  },
};
