import { Photo } from "./photo"
import { Prompt } from "./prompt"

export interface SpotifyArtistData {
    id: string
    name: string
    imageUrl?: string
    spotifyUrl?: string
    followers?: number
    genres?: string[]
    uri?: string
}

export interface Member {
    id: number
    userName: string
    photoUrl: string
    age: number
    knownAs: string
    created: string
    lastActive: string
    gender: string
    introduction: string
    lookingFor: string
    interests: any
    city: string
    country: string
    photos: Photo[]
    
    // New profile fields
    relationshipGoal?: string
    height?: number
    languages?: string[]
    zodiac?: string
    education?: string
    familyPlans?: string
    personalityType?: string
    communicationStyle?: string
    loveStyle?: string
    pets?: string
    drinking?: string
    smoking?: string
    workout?: string
    dietaryPreference?: string
    sleepingHabits?: string
    jobTitle?: string
    company?: string
    school?: string
    passions?: string[]
    prompts?: Prompt[]
    spotifyAnthem?: string
    spotifyArtists?: string[]
    spotifyArtistsData?: SpotifyArtistData[]
    hideAge?: boolean
    hideDistance?: boolean
    enableDiscovery?: boolean
    discoveryPreference?: string
    email?: string
    emailConfirmed?: boolean
    googleId?: string
    googleEmail?: string
    isVerified?: boolean
    
    // Location coordinates for distance calculation
    latitude?: number
    longitude?: number
  }