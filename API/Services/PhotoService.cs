using API.Helpers;
using API.Interfaces;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Microsoft.Extensions.Options;

namespace API.Services
{
    public class PhotoService : IPhotoService
    {
        private readonly Cloudinary _cloudinary;
        private readonly bool _isConfigured;

        public PhotoService(IOptions<CloudinarySettings> config)
        {
            var settings = config.Value;
            
            // Check if Cloudinary is properly configured
            _isConfigured = !string.IsNullOrEmpty(settings?.CloudName) 
                         && !string.IsNullOrEmpty(settings?.ApiKey) 
                         && !string.IsNullOrEmpty(settings?.ApiSecret);
            
            if (_isConfigured)
            {
                var acc = new Account(
                    settings.CloudName,
                    settings.ApiKey,
                    settings.ApiSecret
                );
                _cloudinary = new Cloudinary(acc);
            }
        }

        public bool IsConfigured => _isConfigured;

        public async Task<ImageUploadResult> AddPhotoAsync(IFormFile file)
        {
            if (!_isConfigured)
            {
                throw new InvalidOperationException("Cloudinary is not configured. Please add CloudinarySettings to your appsettings.json file.");
            }

            var uploadResult = new ImageUploadResult();
            
            if(file.Length > 0)
            {
                using var stream = file.OpenReadStream();
                var uploadParams = new ImageUploadParams
                {
                    File = new FileDescription(file.FileName, stream),
                    Transformation = new Transformation().Height(500).Width(500).Crop("fill").Gravity("face"),
                    Folder = "da-net7"
                };

                uploadResult = await _cloudinary.UploadAsync(uploadParams);
            }

            return uploadResult;
        }

        public async Task<DeletionResult> DeletePhotoAsync(string publicId)
        {
            if (!_isConfigured)
            {
                throw new InvalidOperationException("Cloudinary is not configured. Please add CloudinarySettings to your appsettings.json file.");
            }

            var deleteParams = new DeletionParams(publicId);
            return await _cloudinary.DestroyAsync(deleteParams);
        }

        public async Task<ImageUploadResult> AddPhotoFromBase64Async(string base64Image, string folder = "user_photos")
        {
            if (!_isConfigured)
            {
                throw new InvalidOperationException("Cloudinary is not configured. Please add CloudinarySettings to your appsettings.json file.");
            }

            var uploadResult = new ImageUploadResult();

            // Remove data URL prefix if present
            if (base64Image.Contains(","))
            {
                base64Image = base64Image.Split(',')[1];
            }

            var imageBytes = Convert.FromBase64String(base64Image);
            using var stream = new MemoryStream(imageBytes);

            var uploadParams = new ImageUploadParams
            {
                File = new FileDescription("face_capture", stream),
                Transformation = new Transformation().Height(500).Width(500).Crop("fill").Gravity("face"),
                Folder = folder
            };

            uploadResult = await _cloudinary.UploadAsync(uploadParams);
            return uploadResult;
        }
    }
}
