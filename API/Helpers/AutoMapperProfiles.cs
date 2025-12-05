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
                // Map JSON strings to Lists
                .ForMember(dest => dest.Languages,
                        opt => opt.MapFrom(src => string.IsNullOrEmpty(src.LanguagesJson) 
                            ? new List<string>() 
                            : JsonSerializer.Deserialize<List<string>>(src.LanguagesJson) ?? new List<string>()))
                .ForMember(dest => dest.Passions,
                        opt => opt.MapFrom(src => string.IsNullOrEmpty(src.PassionsJson) 
                            ? new List<string>() 
                            : JsonSerializer.Deserialize<List<string>>(src.PassionsJson) ?? new List<string>()))
                .ForMember(dest => dest.Prompts,
                        opt => opt.MapFrom(src => string.IsNullOrEmpty(src.PromptsJson) 
                            ? new List<PromptDto>() 
                            : JsonSerializer.Deserialize<List<PromptDto>>(src.PromptsJson) ?? new List<PromptDto>()))
                .ForMember(dest => dest.SpotifyArtists,
                        opt => opt.MapFrom(src => string.IsNullOrEmpty(src.SpotifyArtistsJson) 
                            ? new List<string>() 
                            : JsonSerializer.Deserialize<List<string>>(src.SpotifyArtistsJson) ?? new List<string>()));

            // Create a simple mapping between the Photo class and the PhotoDto class, where all matching properties will be mapped automatically
            CreateMap<Photo, PhotoDto>();
            
            CreateMap<MemberUpdateDto, AppUser>()
                // Map Lists to JSON strings
                .ForMember(dest => dest.LanguagesJson,
                        opt => opt.MapFrom(src => src.Languages != null && src.Languages.Count > 0
                            ? JsonSerializer.Serialize(src.Languages)
                            : null))
                .ForMember(dest => dest.PassionsJson,
                        opt => opt.MapFrom(src => src.Passions != null && src.Passions.Count > 0
                            ? JsonSerializer.Serialize(src.Passions)
                            : null))
                .ForMember(dest => dest.PromptsJson,
                        opt => opt.MapFrom(src => src.Prompts != null && src.Prompts.Count > 0
                            ? JsonSerializer.Serialize(src.Prompts)
                            : null))
                .ForMember(dest => dest.SpotifyArtistsJson,
                        opt => opt.MapFrom(src => src.SpotifyArtists != null && src.SpotifyArtists.Count > 0
                            ? JsonSerializer.Serialize(src.SpotifyArtists)
                            : null))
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
                    o => o.MapFrom(s => s.Recipient.Photos.FirstOrDefault(x => x.IsMain).Url));

            CreateMap<DateTime, DateTime>().ConvertUsing(d => DateTime.SpecifyKind(d, DateTimeKind.Utc));
            CreateMap<DateTime?, DateTime?>().ConvertUsing(d => d.HasValue ? 
                DateTime.SpecifyKind(d.Value, DateTimeKind.Utc) : null);
        }

    }
}