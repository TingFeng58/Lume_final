using System.ComponentModel.DataAnnotations.Schema;

namespace API.Entities
{
    [Table("UserBlocks")]
    public class UserBlock
    {
        public int Id { get; set; }
        public int BlockerId { get; set; }
        public AppUser Blocker { get; set; }
        public int BlockedUserId { get; set; }
        public AppUser BlockedUser { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}

