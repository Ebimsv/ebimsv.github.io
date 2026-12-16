import profileData from "./profile.json";
import { profileSchema } from "./content-schema";

export const profile = profileSchema.parse(profileData);
