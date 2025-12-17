using CloudinaryDotNet.Actions;

namespace API.Interfaces
{
    public interface IPhotoService
    {
        Task<ImageUploadResult> AddPhotoAsync(IFormFile file);
        Task<ImageUploadResult> AddPhotoFromBase64Async(string base64Image, string folder = "user_photos");
        Task<DeletionResult> DeletePhotoAsync(string publicId);
    }
}