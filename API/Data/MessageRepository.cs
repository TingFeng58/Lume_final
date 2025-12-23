using API.DTOs;
using API.Entities;
using API.Helpers;
using API.Interfaces;
using AutoMapper;
using AutoMapper.QueryableExtensions;
using Microsoft.EntityFrameworkCore;

namespace API.Data
{
    public class MessageRepository : IMessageRepository
    {
        private readonly DataContext _context;
        private readonly IMapper _mapper;

        public MessageRepository(DataContext context, IMapper mapper)
        {
            _context = context;
            _mapper = mapper;
        }

        public void AddGroup(Group group)
        {
            _context.Groups.Add(group);
        }

        public void AddMessage(Message message)
        {
            _context.Messages.Add(message);
        }

        public void DeleteMessage(Message message)
        {
            _context.Messages.Remove(message);
        }

        public async Task<Connection> GetConnection(string connectionId)
        {
            return await _context.Connections.FindAsync(connectionId);
        }

        public async Task<Group> GetGroupForConnection(string connectionId)
        {
            return await _context.Groups
                .Include(x => x.Connections)
                .Where(x => x.Connections.Any(c => c.ConnectionId == connectionId))
                .FirstOrDefaultAsync();
        }

        public async Task<Message> GetMessage(int id)
        {
            return await _context.Messages
                .Include(m => m.Reactions)
                    .ThenInclude(r => r.User)
                .Include(m => m.ReplyToMessage)
                .FirstOrDefaultAsync(m => m.Id == id);
        }

        public async Task<Group> GetMessagegroup(string groupName)
        {
            return await _context.Groups
                .Include(x => x.Connections)
                .FirstOrDefaultAsync(x => x.Name == groupName);
        }

        public async Task<PagedList<MessageDto>> GetMessagesForUser(MessageParams messageParams)
        {
            var query = _context.Messages
                .OrderByDescending(x => x.MessageSent)
                .AsQueryable();
            
            // Get current user to check blocked relationships
            var currentUser = await _context.Users
                .FirstOrDefaultAsync(u => u.UserName == messageParams.Username);

            if (currentUser != null)
            {
                // Get list of user IDs that current user has blocked or been blocked by
                var blockedUserIds = await _context.UserBlocks
                    .Where(ub => ub.BlockerId == currentUser.Id || ub.BlockedUserId == currentUser.Id)
                    .Select(ub => ub.BlockerId == currentUser.Id ? ub.BlockedUserId : ub.BlockerId)
                    .ToListAsync();

                // Exclude messages from/to blocked users
                if (blockedUserIds.Any())
                {
                    var blockedUsernames = await _context.Users
                        .Where(u => blockedUserIds.Contains(u.Id))
                        .Select(u => u.UserName)
                        .ToListAsync();

                    query = query.Where(m => 
                        !blockedUsernames.Contains(m.SenderUsername) && 
                        !blockedUsernames.Contains(m.RecipientUsername));
                }
            }
            
            query = messageParams.Container switch
            {
                "Inbox" => query.Where(u => u.RecipientUsername == messageParams.Username && u.RecipientDeleted == false),
                "Outbox" => query.Where(u => u.SenderUsername == messageParams.Username && u.SenderDeleted == false),
                _ => query.Where(u => u.RecipientUsername == messageParams.Username && u.RecipientDeleted == false && u.DateRead == null)
            };

            var messages = query.ProjectTo<MessageDto>(_mapper.ConfigurationProvider);

            return await PagedList<MessageDto>
                .CreateAsync(messages, messageParams.PageNumber, messageParams.PageSize);

        }

        public async Task<IEnumerable<MessageDto>> GetMessageThread(string currentUserName, string recipientUsername)
        {
            // Check if users are blocked
            var currentUser = await _context.Users.FirstOrDefaultAsync(u => u.UserName == currentUserName);
            var recipientUser = await _context.Users.FirstOrDefaultAsync(u => u.UserName == recipientUsername);

            if (currentUser != null && recipientUser != null)
            {
                var isBlocked = await _context.UserBlocks
                    .AnyAsync(ub => 
                        (ub.BlockerId == currentUser.Id && ub.BlockedUserId == recipientUser.Id) ||
                        (ub.BlockerId == recipientUser.Id && ub.BlockedUserId == currentUser.Id));

                if (isBlocked)
                {
                    // Return empty list if users are blocked
                    return new List<MessageDto>();
                }
            }

            var query = _context.Messages
                .Where(
                    m => m.RecipientUsername == currentUserName && m.RecipientDeleted == false &&
                    m.SenderUsername == recipientUsername || 
                    m.RecipientUsername == recipientUsername && m.SenderDeleted == false && 
                    m.SenderUsername == currentUserName
                )
                .OrderBy(m => m.MessageSent)
                .AsQueryable();
            
            var unreadMessages = query.Where(m => m.DateRead == null
                && m.RecipientUsername == currentUserName).ToList();

            if(unreadMessages.Any())
            {
                foreach(var message in unreadMessages)
                {
                    message.DateRead = DateTime.UtcNow;
                }

                await _context.SaveChangesAsync();
            }

            return await query.ProjectTo<MessageDto>(_mapper.ConfigurationProvider).ToListAsync();
        }

        public void RemoveConnection(Connection connection)
        {
            _context.Connections.Remove(connection);
        }

        public async Task<IEnumerable<ConversationDto>> GetConversations(string currentUserName)
        {
            var currentUser = await _context.Users
                .FirstOrDefaultAsync(u => u.UserName == currentUserName);

            if (currentUser == null)
                return new List<ConversationDto>();

            // Get all unique conversation partners
            var sentMessages = await _context.Messages
                .Where(m => m.SenderUsername == currentUserName && !m.SenderDeleted)
                .Select(m => new { m.RecipientUsername, m.RecipientId })
                .Distinct()
                .ToListAsync();

            var receivedMessages = await _context.Messages
                .Where(m => m.RecipientUsername == currentUserName && !m.RecipientDeleted)
                .Select(m => new { m.SenderUsername, m.SenderId })
                .Distinct()
                .ToListAsync();

            var allPartners = sentMessages
                .Select(m => new { Username = m.RecipientUsername, UserId = m.RecipientId })
                .Union(receivedMessages.Select(m => new { Username = m.SenderUsername, UserId = m.SenderId }))
                .Distinct()
                .ToList();

            // Exclude blocked users
            var blockedUserIds = await _context.UserBlocks
                .Where(ub => ub.BlockerId == currentUser.Id || ub.BlockedUserId == currentUser.Id)
                .Select(ub => ub.BlockerId == currentUser.Id ? ub.BlockedUserId : ub.BlockerId)
                .ToListAsync();

            var conversations = new List<ConversationDto>();

            foreach (var partner in allPartners)
            {
                if (blockedUserIds.Contains(partner.UserId))
                    continue;

                // Get last message in this conversation
                var lastMessage = await _context.Messages
                    .Where(m =>
                        ((m.SenderUsername == currentUserName && m.RecipientUsername == partner.Username && !m.SenderDeleted) ||
                         (m.RecipientUsername == currentUserName && m.SenderUsername == partner.Username && !m.RecipientDeleted)))
                    .OrderByDescending(m => m.MessageSent)
                    .FirstOrDefaultAsync();

                if (lastMessage == null)
                    continue;

                // Get unread count
                var unreadCount = await _context.Messages
                    .CountAsync(m =>
                        m.SenderUsername == partner.Username &&
                        m.RecipientUsername == currentUserName &&
                        m.DateRead == null &&
                        !m.RecipientDeleted);

                // Get partner's photo
                var partnerUser = await _context.Users
                    .Include(u => u.Photos)
                    .FirstOrDefaultAsync(u => u.UserName == partner.Username);

                var photoUrl = partnerUser?.Photos?.FirstOrDefault(p => p.IsMain && p.IsApproved)?.Url;

                conversations.Add(new ConversationDto
                {
                    OtherUsername = partner.Username,
                    OtherPhotoUrl = photoUrl ?? "./assets/user.png",
                    LastMessageContent = lastMessage.Content,
                    LastMessageDate = lastMessage.MessageSent,
                    IsUnread = unreadCount > 0,
                    UnreadCount = unreadCount
                });
            }

            return conversations.OrderByDescending(c => c.LastMessageDate);
        }

        // Reaction methods
        public void AddReaction(MessageReaction reaction)
        {
            _context.MessageReactions.Add(reaction);
        }

        public void RemoveReaction(MessageReaction reaction)
        {
            _context.MessageReactions.Remove(reaction);
        }

        public async Task<MessageReaction> GetReaction(int messageId, int userId, string emoji)
        {
            return await _context.MessageReactions
                .FirstOrDefaultAsync(r => r.MessageId == messageId && r.UserId == userId && r.Emoji == emoji);
        }

        public async Task<int> GetMessageCountBetweenUsers(int senderId, int recipientId)
        {
            return await _context.Messages
                .Where(m => m.SenderId == senderId && m.RecipientId == recipientId)
                .CountAsync();
        }
    }
}
