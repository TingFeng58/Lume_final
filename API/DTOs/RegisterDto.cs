using System.ComponentModel.DataAnnotations;

namespace API.DTOs
{
    public class RegisterDto
    {
        [Required]
        public string  Username { get; set; }
        [Required]
        [EmailAddress]
        public string  Email { get; set; }
        public string  KnownAs { get; set; }
        [Required]
        public string  Gender { get; set; }
        [Required]
        public DateOnly?  DateOfBirth { get; set; }
        [Required]
        [StringLength(100, MinimumLength = 8)]
        [RegularExpression(@"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$", 
            ErrorMessage = "Password must be at least 8 characters and contain uppercase, lowercase, number, and special character")]
        public string Password { get; set; }
        
        // Optional Google sign-up fields
        public string? GoogleId { get; set; }
    }
}