using API.DTOs;
using API.Entities;
using API.Extensions;
using API.Interfaces;
using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace API.SignalR
{
    [Authorize]
    public class MessageHub : Hub{
        private readonly IUnitOfWork _uow;
        private readonly IMapper _mapper;
        private readonly IHubContext<PresenceHub> _presenceHub;

        public MessageHub(IUnitOfWork uow, IMapper mapper, IHubContext<PresenceHub> presenceHub)
        {
            _uow = uow;
            _mapper = mapper;
            _presenceHub = presenceHub;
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

            if(group.Connections.Any(x => x.Username == recipient.UserName))
            {
                message.DateRead = DateTime.UtcNow;
            }
            else
            {
                var connections = await PresenceTracker.GetConnectionsForUser(recipient.UserName);

                if(connections != null)
                {
                    await _presenceHub.Clients.Clients(connections).SendAsync("NewMessageReceived", 
                        new {username = sender.UserName, knownAs = sender.KnownAs});
                }
            }

            _uow.MessageRepository.AddMessage(message);

            if(await _uow.Complete()) 
            {
                await Clients.Group(groupName).SendAsync("NewMessage" , _mapper.Map<MessageDto>(message));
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