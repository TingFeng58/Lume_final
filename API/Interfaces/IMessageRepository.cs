using API.DTOs;
using API.Entities;
using API.Helpers;

namespace API.Interfaces
{
    public interface IMessageRepository
    {
        void AddMessage(Message message);
        void DeleteMessage(Message message);
        Task<Message> GetMessage(int id);
        Task<PagedList<MessageDto>> GetMessagesForUser(MessageParams messageParams);
        Task<IEnumerable<MessageDto>> GetMessageThread(string currentUserName, string recipientUsername);
        Task<IEnumerable<ConversationDto>> GetConversations(string currentUserName);
        void AddGroup(Group group);
        void RemoveConnection(Connection connection);
        Task<Connection> GetConnection(string connectionId);
        Task<Group> GetMessagegroup(string groupName);
        Task<Group> GetGroupForConnection(string connectionId);
        
        // Reaction methods
        void AddReaction(MessageReaction reaction);
        void RemoveReaction(MessageReaction reaction);
        Task<MessageReaction> GetReaction(int messageId, int userId, string emoji);
        
        // Message count for pre-match limit
        Task<int> GetMessageCountBetweenUsers(int senderId, int recipientId);
    }
}
