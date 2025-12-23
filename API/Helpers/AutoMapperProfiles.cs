using API.DTOs;
using API.Entities;
using API.Extensions;
using AutoMapper;
using System.Text.Json;

namespace API.Helpers
{
    public class AutoMapperProfiles : Profile
    {
        public AutoMapperProfiles()
        {
            // Create a mapping between the AppUser class and the MemberDto class
            CreateMap<AppUser, MemberDto>()
                // Map the PhotoUrl property in MemberDto to the URL of the main photo (IsMain) from the Photos collection in AppUser
                .ForMember(dest => dest.PhotoUrl,  
                        opt => opt.MapFrom(src => src.Photos.FirstOrDefault(x => x.IsMain).Url))
                // Map the Age property in MemberDto to be calculated from the DateOfBirth in AppUser using a CalculateAge() method
                .ForMember(dest => dest.Age, 
                        opt => opt.MapFrom(src => src.DateOfBirth.CalculateAge()))
                // Map JSON strings to Lists - using helper methods to avoid expression tree issues with optional parameters
                .ForMember(dest => dest.Languages,
                        opt => opt.MapFrom(src => DeserializeJsonList<string>(src.LanguagesJson)))
                .ForMember(dest => dest.Passions,
                        opt => opt.MapFrom(src => DeserializeJsonList<string>(src.PassionsJson)))
                .ForMember(dest => dest.Prompts,
                        opt => opt.MapFrom(src => DeserializeJsonList<PromptDto>(src.PromptsJson)))
                .ForMember(dest => dest.SpotifyArtists,
                        opt => opt.MapFrom(src => DeserializeJsonList<string>(src.SpotifyArtistsJson)))
                .ForMember(dest => dest.SpotifyArtistsData,
                        opt => opt.MapFrom(src => DeserializeJsonList<SpotifyArtistDataDto>(src.SpotifyArtistsJson)))
                // Explicitly map IsVerified to ensure it's included
                .ForMember(dest => dest.IsVerified,
                        opt => opt.MapFrom(src => src.IsVerified))
                // Explicitly map location coordinates to ensure they're included
                .ForMember(dest => dest.Latitude,
                        opt => opt.MapFrom(src => src.Latitude))
                .ForMember(dest => dest.Longitude,
                        opt => opt.MapFrom(src => src.Longitude))
                // Map notification preferences
                .ForMember(dest => dest.EmailNotificationsJson,
                        opt => opt.MapFrom(src => src.EmailNotificationsJson))
                .ForMember(dest => dest.PushNotificationsJson,
                        opt => opt.MapFrom(src => src.PushNotificationsJson))
                .ForMember(dest => dest.ThemePreference,
                        opt => opt.MapFrom(src => src.ThemePreference));

            // Create a simple mapping between the Photo class and the PhotoDto class, where all matching properties will be mapped automatically
            CreateMap<Photo, PhotoDto>();
            
            CreateMap<MemberUpdateDto, AppUser>()
                // Map Lists to JSON strings - using helper methods to avoid expression tree issues with optional parameters
                .ForMember(dest => dest.LanguagesJson,
                        opt => opt.MapFrom(src => SerializeJsonList(src.Languages)))
                .ForMember(dest => dest.PassionsJson,
                        opt => opt.MapFrom(src => SerializeJsonList(src.Passions)))
                .ForMember(dest => dest.PromptsJson,
                        opt => opt.MapFrom(src => SerializeJsonList(src.Prompts)))
                .ForMember(dest => dest.SpotifyArtistsJson,
                        opt => opt.MapFrom(src => src.SpotifyArtistsData != null && src.SpotifyArtistsData.Count > 0 
                            ? SerializeJsonList(src.SpotifyArtistsData) 
                            : SerializeJsonList(src.SpotifyArtists)))
                // Explicitly map location coordinates to ensure they're saved
                .ForMember(dest => dest.Latitude,
                        opt => opt.MapFrom(src => src.Latitude))
                .ForMember(dest => dest.Longitude,
                        opt => opt.MapFrom(src => src.Longitude))
                // Map notification preferences
                .ForMember(dest => dest.EmailNotificationsJson,
                        opt => opt.MapFrom(src => src.EmailNotificationsJson))
                .ForMember(dest => dest.PushNotificationsJson,
                        opt => opt.MapFrom(src => src.PushNotificationsJson))
                .ForMember(dest => dest.ThemePreference,
                        opt => opt.MapFrom(src => src.ThemePreference))
                // Ignore properties that shouldn't be updated from DTO
                .ForMember(dest => dest.Id, opt => opt.Ignore())
                .ForMember(dest => dest.UserName, opt => opt.Ignore())
                .ForMember(dest => dest.DateOfBirth, opt => opt.Ignore())
                .ForMember(dest => dest.Created, opt => opt.Ignore())
                .ForMember(dest => dest.Photos, opt => opt.Ignore())
                .ForMember(dest => dest.LikedByUsers, opt => opt.Ignore())
                .ForMember(dest => dest.LikedUsers, opt => opt.Ignore())
                .ForMember(dest => dest.MessagesSent, opt => opt.Ignore())
                .ForMember(dest => dest.MessagesRecieved, opt => opt.Ignore())
                .ForMember(dest => dest.UserRoles, opt => opt.Ignore());

            CreateMap<RegisterDto, AppUser>();

            CreateMap<Message, MessageDto>()
                .ForMember(d => d.SenderPhotoUrl, 
                    o => o.MapFrom(s => s.Sender.Photos.FirstOrDefault(x => x.IsMain).Url))
                .ForMember(d => d.RecipientPhotoUrl, 
                    o => o.MapFrom(s => s.Recipient.Photos.FirstOrDefault(x => x.IsMain).Url))
                .ForMember(d => d.Reactions,
                    o => o.MapFrom(s => s.Reactions))
                .ForMember(d => d.ReplyToMessage,
                    o => o.MapFrom(s => s.ReplyToMessage));

            CreateMap<Message, ReplyMessageDto>();
            
            CreateMap<MessageReaction, MessageReactionDto>()
                .ForMember(d => d.Username, o => o.MapFrom(s => s.User.UserName));

            CreateMap<DateTime, DateTime>().ConvertUsing(d => DateTime.SpecifyKind(d, DateTimeKind.Utc));
            CreateMap<DateTime?, DateTime?>().ConvertUsing(d => d.HasValue ? 
                DateTime.SpecifyKind(d.Value, DateTimeKind.Utc) : null);
        }

        // Helper methods to avoid expression tree issues with JsonSerializer optional parameters
        // These methods explicitly specify all parameters to avoid optional argument issues in expression trees
        private static List<T> DeserializeJsonList<T>(string json)
        {
            if (string.IsNullOrEmpty(json))
                return new List<T>();
            
            try
            {
                var options = new JsonSerializerOptions();
                var result = JsonSerializer.Deserialize<List<T>>(json, options);
                return result ?? new List<T>();
            }
            catch
            {
                return new List<T>();
            }
        }

        private static string SerializeJsonList<T>(List<T> list)
        {
            if (list == null || list.Count == 0)
                return null;
            
            try
            {
                var options = new JsonSerializerOptions();
                return JsonSerializer.Serialize(list, options);
            }
            catch
            {
                return null;
            }
        }
    }
}