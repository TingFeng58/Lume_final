using API.DTOs;
using API.Entities;
using API.Extensions;
using API.Interfaces;
using API.Services;
using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using System.Text.Json;

namespace API.SignalR
{
    [Authorize]
    public class MessageHub : Hub{
        private readonly IUnitOfWork _uow;
        private readonly IMapper _mapper;
        private readonly IHubContext<PresenceHub> _presenceHub;
        private readonly IEmailService _emailService;
        private readonly ILogger<MessageHub> _logger;

        public MessageHub(IUnitOfWork uow, IMapper mapper, IHubContext<PresenceHub> presenceHub, 
            IEmailService emailService, ILogger<MessageHub> logger)
        {
            _uow = uow;
            _mapper = mapper;
            _presenceHub = presenceHub;
            _emailService = emailService;
            _logger = logger;
        }

        public override async Task OnConnectedAsync()
        {
            var httpContext = Context.GetHttpContext();
            var otherUser = httpContext.Request.Query["user"];
            var groupName = GetGroupName(Context.User.GetUsername(), otherUser);
            await Groups.AddToGroupAsync(Context.ConnectionId, groupName);
            var group = await AddToGroup(groupName);

            await Clients.Group(groupName).SendAsync("UpdatedGroup", group);

            var messages = await _uow.MessageRepository
                .GetMessageThread(Context.User.GetUsername(), otherUser);

            if(_uow.HasChanges()) await _uow.Complete();
            
            await Clients.Caller.SendAsync("ReceiveMessageThread" , messages);
        }

        public override async Task OnDisconnectedAsync(Exception exception)
        {
            var group = await RemoveFromMessageGroup();
            await Clients.Group(group.Name).SendAsync("UpdatedGroup");
            await base.OnDisconnectedAsync(exception);
        }

        public async Task SendMessage(CreateMessageDto createMessageDto)
        {
             var username = Context.User.GetUsername();

            if(username == createMessageDto.RecipientUsername.ToLower()) 
                throw new HubException("You cannot send messages to yourself.");

            var sender = await _uow.UserRepository.GetUserByUsernameAsync(username);
            var recipient = await _uow.UserRepository.GetUserByUsernameAsync(createMessageDto.RecipientUsername);

            if(recipient == null) throw new HubException("User not found.");

            // Check if users have mutual match
            var hasMutualMatch = await _uow.LikesRepository.CheckMutualLike(sender.Id, recipient.Id);
            var senderLikedRecipient = await _uow.LikesRepository.CheckUserLike(sender.Id, recipient.Id);

            // Must have liked recipient to message them
            if (!hasMutualMatch && !senderLikedRecipient)
            {
                throw new HubException("You can only message users you've liked. Like them first to start a conversation.");
            }

            // If not mutual match, enforce 3-message limit per direction
            if (!hasMutualMatch)
            {
                var messageCount = await _uow.MessageRepository.GetMessageCountBetweenUsers(sender.Id, recipient.Id);
                if (messageCount >= 3)
                {
                    throw new HubException($"You've reached the 3-message limit. Match with {recipient.KnownAs} to continue chatting!");
                }
            }

            var message = new Message
            {
                Sender = sender,
                Recipient = recipient,
                SenderUsername = sender.UserName,
                RecipientUsername = recipient.UserName,
                Content = createMessageDto.Content,
                PhotoUrl = createMessageDto.PhotoUrl,
                PublicId = createMessageDto.PublicId,
                ReplyToMessageId = createMessageDto.ReplyToMessageId
            };

            var groupName = GetGroupName(sender.UserName, recipient.UserName); 

            var group = await _uow.MessageRepository.GetMessagegroup(groupName);

            bool recipientOnline = false;
            if(group.Connections.Any(x => x.Username == recipient.UserName))
            {
                message.DateRead = DateTime.UtcNow;
                recipientOnline = true;
            }
            else
            {
                var connections = await PresenceTracker.GetConnectionsForUser(recipient.UserName);

                if(connections != null)
                {
                    await _presenceHub.Clients.Clients(connections).SendAsync("NewMessageReceived", 
                        new {username = sender.UserName, knownAs = sender.KnownAs});
                    recipientOnline = true;
                }
            }

            _uow.MessageRepository.AddMessage(message);

            if(await _uow.Complete()) 
            {
                await Clients.Group(groupName).SendAsync("NewMessage" , _mapper.Map<MessageDto>(message));
                
                // Send email notification if recipient is offline and has message notifications enabled
                if (!recipientOnline)
                {
                    await SendMessageEmailNotificationAsync(sender, recipient, createMessageDto.Content);
                }
            }
        }

        private async Task SendMessageEmailNotificationAsync(AppUser sender, AppUser recipient, string messageContent)
        {
            try
            {
                // Check if recipient should receive message email notifications
                if (!ShouldSendMessageEmail(recipient))
                {
                    _logger.LogDebug("Skipping message email for {User} - notifications disabled or email not confirmed", recipient.UserName);
                    return;
                }

                await _emailService.SendNewMessageEmailAsync(
                    recipient.Email,
                    recipient.KnownAs ?? recipient.UserName,
                    sender.KnownAs ?? sender.UserName,
                    messageContent
                );
                _logger.LogInformation("Sent message notification email to {User}", recipient.UserName);
            }
            catch (Exception ex)
            {
                // Don't fail the message send if email fails
                _logger.LogError(ex, "Error sending message notification email to {User}", recipient.UserName);
            }
        }

        private bool ShouldSendMessageEmail(AppUser user)
        {
            // Check if user has email and email is confirmed
            if (string.IsNullOrEmpty(user.Email) || !user.EmailConfirmed)
                return false;

            // Check email notification preferences
            if (string.IsNullOrEmpty(user.EmailNotificationsJson))
                return true; // Default to sending if no preferences set

            try
            {
                var preferences = JsonSerializer.Deserialize<EmailNotificationPreferencesDto>(user.EmailNotificationsJson);
                return preferences?.Messages ?? true;
            }
            catch
            {
                return true; // Default to sending if preferences can't be parsed
            }
        }

        private string GetGroupName(string caller, string other)
        {
            var stringCompare = string.CompareOrdinal(caller, other) < 0;

            return stringCompare ? $"{caller}-{other}" : $"{other}-{caller}";
        }

        private async Task<Group> AddToGroup(string groupName)
        {
            var group = await _uow.MessageRepository.GetMessagegroup(groupName);
            var connection = new Connection(Context.ConnectionId, Context.User.GetUsername());

            if(group == null)
            {
                group = new Group(groupName);
                _uow.MessageRepository.AddGroup(group);
            }

            group.Connections.Add(connection);

            if(await _uow.Complete()) return group;

            throw new HubException("Failed to add to group.");
        }

        private async Task<Group> RemoveFromMessageGroup()
        {
            var group = await _uow.MessageRepository.GetGroupForConnection(Context.ConnectionId);
            var connection = group.Connections.FirstOrDefault(x => x.ConnectionId == Context.ConnectionId);
            _uow.MessageRepository.RemoveConnection(connection);
            if (await _uow.Complete()) return group;

            throw new HubException("Failed to remove from group.");
        }
    }
}
