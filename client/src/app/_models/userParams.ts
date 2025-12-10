import { User } from "./user";

export class UserParams{
    gender: string;
    minAge = 18;
    maxAge = 99;
    pageNumber = 1;
    pageSize = 5;
    orderBy = 'lastActive';
    goal?: string; // Relationship goal filter: "long-term", "short-term", "friends"
    interests?: string[]; // Shared interests or hobbies filter

    constructor(user: User){
        this.gender = user.gender === 'female' ? 'male' : 'female';
    }
}