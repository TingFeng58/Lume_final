using System.ComponentModel.DataAnnotations.Schema;

namespace API.Entities
{
    [Table("UserHides")]
    public class UserHide
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public AppUser User { get; set; }
        public int HiddenUserId { get; set; }
        public AppUser HiddenUser { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}

