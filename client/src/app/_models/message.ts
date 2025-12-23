export interface Message {
    id: number;
    senderId: number;
    senderUsername: string;
    senderPhotoUrl: string;
    recipientId: number;
    recipientUsername: string;
    recipientPhotoUrl: string;
    content: string;
    photoUrl?: string;
    dateRead?: Date;
    messageSent: Date;

    // Reply feature
    replyToMessageId?: number;
    replyToMessage?: ReplyMessage;

    // Pin feature
    isPinned?: boolean;

    // Reactions
    reactions?: MessageReaction[];
}

export interface ReplyMessage {
    id: number;
    senderUsername: string;
    content: string;
    photoUrl?: string;
}

export interface MessageReaction {
    emoji: string;
    username: string;
}
