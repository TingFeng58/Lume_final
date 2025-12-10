import { Photo } from "./photo"
import { Prompt } from "./prompt"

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
    hideAge?: boolean
    hideDistance?: boolean
    enableDiscovery?: boolean
    discoveryPreference?: string
    email?: string
    emailConfirmed?: boolean
    googleId?: string
    googleEmail?: string
    isVerified?: boolean
  }