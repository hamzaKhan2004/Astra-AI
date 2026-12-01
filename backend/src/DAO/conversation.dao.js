import ConversationModel from '../models/conversation.model.js';

/**
 * Find a conversation by its identifier and user ownership.
 * @param {string} conversationId
 * @param {string} userId
 * @return {Promise<import('mongoose').HydratedDocument<unknown> | null>}
 */
export async function findConversationByIdAndUserId(conversationId, userId) {
    return ConversationModel.findOne({ _id: conversationId, userId });
}

/**
 * Find all the conversation by the userId
 * @param {string} userId
 * @return {Promise<import('mongoose').HydratedDocument<unknown> | null>[]}
 */
export async function findConversationsByUserId(userId) {
    return await ConversationModel.find({ userId })
}



/**
 * Create a conversation
 * @param {{userId: import('mongoose').Types.ObjectId | string, title: string}} input
 * @returns {Promise<import('mongoose').HydratedDocument<unknown>>}
 */
export async function createConversation(input) {
    const conversation = new ConversationModel({
        userId: input.userId,
        title: input.title,
        titleSource: 'ai',
        lastMessageAt: new Date(),
    });
    await conversation.save();
    return conversation;
}