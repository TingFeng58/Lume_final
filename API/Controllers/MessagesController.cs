using API.Data;
using API.DTOs;
using API.Entities;
using API.Extensions;
using API.Helpers;
using API.Interfaces;
using AutoMapper;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers
{
    public class MessagesController : BaseApiController
    {
        private readonly IUnitOfWork _uow;
        public readonly IMapper _mapper;
        private readonly IPhotoService _photoService;
        public MessagesController(IUnitOfWork uow, IMapper mapper, IPhotoService photoService)
        {
            _uow = uow;
            _mapper = mapper;
            _photoService = photoService;
        }

        [HttpPost]
        public async Task<ActionResult<MessageDto>> CreateMessage(CreateMessageDto createMessageDto)
        {
            var username = User.GetUsername();

            if(username == createMessageDto.RecipientUsername.ToLower()) 
                return BadRequest("You cannot send messages to yourself.");

            var sender = await _uow.UserRepository.GetUserByUsernameAsync(username);
            var recipient = await _uow.UserRepository.GetUserByUsernameAsync(createMessageDto.RecipientUsername);

            if(recipient == null) return NotFound();

            // Check if users have mutual match
            var hasMutualMatch = await _uow.LikesRepository.CheckMutualLike(sender.Id, recipient.Id);
            var senderLikedRecipient = await _uow.LikesRepository.CheckUserLike(sender.Id, recipient.Id);

            // Must have liked recipient to message them
            if (!hasMutualMatch && !senderLikedRecipient)
            {
                return BadRequest("You can only message users you've liked. Like them first to start a conversation.");
            }

            // If not mutual match, enforce 3-message limit per direction
            if (!hasMutualMatch)
            {
                var messageCount = await _uow.MessageRepository.GetMessageCountBetweenUsers(sender.Id, recipient.Id);
                if (messageCount >= 3)
                {
                    return BadRequest($"You've reached the 3-message limit. Match with {recipient.KnownAs} to continue chatting!");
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
                PublicId = createMessageDto.PublicId
            };

            _uow.MessageRepository.AddMessage(message);

            if(await _uow.Complete()) return Ok(_mapper.Map<MessageDto>(message));

            return BadRequest("Failed to send message.");
        }

        [HttpGet]
        public async Task<ActionResult<PagedList<MessageDto>>> GetMessagesForUser([FromQuery] 
            MessageParams messageParams)
        {
            messageParams.Username = User.GetUsername();

            var messages = await _uow.MessageRepository.GetMessagesForUser(messageParams);

            Response.AddPaginationHeader(new PaginationHeader(messages.CurrentPage, messages.PageSize, 
                messages.TotalCount, messages.TotalPage));

            return messages;
        }

        [HttpGet("conversations")]
        public async Task<ActionResult<IEnumerable<ConversationDto>>> GetConversations()
        {
            var username = User.GetUsername();
            var conversations = await _uow.MessageRepository.GetConversations(username);
            return Ok(conversations);
        }

        [HttpGet("status/{recipientUsername}")]
        public async Task<ActionResult<object>> GetChatStatus(string recipientUsername)
        {
            var username = User.GetUsername();
            var sender = await _uow.UserRepository.GetUserByUsernameAsync(username);
            var recipient = await _uow.UserRepository.GetUserByUsernameAsync(recipientUsername);

            if (recipient == null) return NotFound();

            var isMatched = await _uow.LikesRepository.CheckMutualLike(sender.Id, recipient.Id);
            var messagesSent = await _uow.MessageRepository.GetMessageCountBetweenUsers(sender.Id, recipient.Id);
            var messagesRemaining = isMatched ? -1 : Math.Max(0, 3 - messagesSent); // -1 means unlimited

            return Ok(new {
                isMatched,
                messagesSent,
                messagesRemaining,
                recipientKnownAs = recipient.KnownAs
            });
        }

        [HttpPost("upload")]
        public async Task<ActionResult<object>> UploadMessagePhoto(IFormFile file)
        {
            if (file == null || file.Length == 0)
                return BadRequest("No file uploaded.");

            var result = await _photoService.AddPhotoAsync(file);

            if (result.Error != null)
                return BadRequest(result.Error.Message);

            return Ok(new
            {
                url = result.SecureUrl.AbsoluteUri,
                publicId = result.PublicId
            });
        }

        [HttpGet("thread/{username}")]
        public async Task<ActionResult<IEnumerable<MessageDto>>> GetMessageThread(string username)
        {
            var currentUsername = User.GetUsername();
            return Ok(await _uow.MessageRepository.GetMessageThread(currentUsername, username));
        }

        [HttpDelete("{id}")]
        public async Task<ActionResult> DeleteMessage(int id)
        {
            var username = User.GetUsername();

            var message = await _uow.MessageRepository.GetMessage(id);

            if(message.SenderUsername != username && message.RecipientUsername != username) 
                return Unauthorized();

            if(message.SenderUsername == username) message.SenderDeleted = true;
            if(message.RecipientUsername == username) message.RecipientDeleted = true;

            if(message.SenderDeleted && message.RecipientDeleted)
            {
                _uow.MessageRepository.DeleteMessage(message);
            }

            if(await _uow.Complete()) return Ok();

            return BadRequest("Problem deleting the message.");
        }

        [HttpPut("{id}")]
        public async Task<ActionResult> EditMessage(int id, [FromBody] EditMessageDto editMessageDto)
        {
            var username = User.GetUsername();
            var message = await _uow.MessageRepository.GetMessage(id);

            if (message == null) return NotFound();
            if (message.SenderUsername != username) 
                return Unauthorized("You can only edit your own messages");

            message.Content = editMessageDto.Content;

            if (await _uow.Complete()) return Ok();
            return BadRequest("Failed to edit message.");
        }

        [HttpPost("{id}/reactions")]
        public async Task<ActionResult> AddReaction(int id, [FromBody] AddReactionDto addReactionDto)
        {
            var username = User.GetUsername();
            var user = await _uow.UserRepository.GetUserByUsernameAsync(username);
            var message = await _uow.MessageRepository.GetMessage(id);

            if (message == null) return NotFound();

            // Check if user already reacted with this emoji
            var existingReaction = await _uow.MessageRepository.GetReaction(id, user.Id, addReactionDto.Emoji);
            if (existingReaction != null)
                return BadRequest("You already reacted with this emoji");

            var reaction = new MessageReaction
            {
                MessageId = id,
                UserId = user.Id,
                Emoji = addReactionDto.Emoji
            };

            _uow.MessageRepository.AddReaction(reaction);

            if (await _uow.Complete()) return Ok();
            return BadRequest("Failed to add reaction.");
        }

        [HttpDelete("{id}/reactions/{emoji}")]
        public async Task<ActionResult> RemoveReaction(int id, string emoji)
        {
            var username = User.GetUsername();
            var user = await _uow.UserRepository.GetUserByUsernameAsync(username);

            var reaction = await _uow.MessageRepository.GetReaction(id, user.Id, emoji);
            if (reaction == null) return NotFound();

            _uow.MessageRepository.RemoveReaction(reaction);

            if (await _uow.Complete()) return Ok();
            return BadRequest("Failed to remove reaction.");
        }

        [HttpPut("{id}/pin")]
        public async Task<ActionResult> TogglePinMessage(int id)
        {
            var username = User.GetUsername();
            var message = await _uow.MessageRepository.GetMessage(id);

            if (message == null) return NotFound();
            
            // Only participants can pin
            if (message.SenderUsername != username && message.RecipientUsername != username)
                return Unauthorized();

            message.IsPinned = !message.IsPinned;

            if (await _uow.Complete()) return Ok(new { isPinned = message.IsPinned });
            return BadRequest("Failed to toggle pin.");
        }
    }
}
