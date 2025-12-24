using API.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace API.Data;

public class DataContext : IdentityDbContext<AppUser, AppRole, int, 
    IdentityUserClaim<int>, AppUserRole, IdentityUserLogin<int>, 
    IdentityRoleClaim<int>, IdentityUserToken<int>>
{
    public DataContext(DbContextOptions options) : base(options)
    {
    }

    public DbSet<UserLike> Likes { get; set; }
    public DbSet<Message> Messages { get; set; }
    public DbSet<MessageReaction> MessageReactions { get; set; }
    public DbSet<Group> Groups { get; set; }
    public DbSet<Connection> Connections { get; set; }
    public DbSet<Photo> Photos { get; set; }
    public DbSet<Report> Reports { get; set; }
    public DbSet<UserBlock> UserBlocks { get; set; }
    public DbSet<UserHide> UserHides { get; set; }
    public DbSet<UnsuspendRequest> UnsuspendRequests { get; set; }
    public DbSet<PhotoRejection> PhotoRejections { get; set; }
    public DbSet<VerificationRequest> VerificationRequests { get; set; }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<AppUser>()
            .HasMany(ur => ur.UserRoles)
            .WithOne(u => u.User)
            .HasForeignKey(ur => ur.UserId)
            .IsRequired();

        builder.Entity<AppRole>()
            .HasMany(ur => ur.UserRoles)
            .WithOne(u => u.Role)
            .HasForeignKey(ur => ur.RoleId)
            .IsRequired();

        builder.Entity<UserLike>()
            .HasKey(k => new {k.SourceUserId, k.TargetUserId});

        builder.Entity<UserLike>()
            .HasOne(s => s.SourceUser)
            .WithMany(l => l.LikedUsers)
            .HasForeignKey(s => s.SourceUserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Entity<UserLike>()
            .HasOne(s => s.TargetUser)
            .WithMany(l => l.LikedByUsers)
            .HasForeignKey(s => s.TargetUserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Entity<Message>()
            .HasOne(u => u.Recipient)
            .WithMany(m => m.MessagesRecieved)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Entity<Message>()
            .HasOne(u => u.Sender)
            .WithMany(m => m.MessagesSent)
            .OnDelete(DeleteBehavior.Restrict);
        
        // Message self-reference for replies
        builder.Entity<Message>()
            .HasOne(m => m.ReplyToMessage)
            .WithMany()
            .HasForeignKey(m => m.ReplyToMessageId)
            .OnDelete(DeleteBehavior.SetNull);
        
        // MessageReaction configuration
        builder.Entity<MessageReaction>()
            .HasOne(r => r.Message)
            .WithMany(m => m.Reactions)
            .HasForeignKey(r => r.MessageId)
            .OnDelete(DeleteBehavior.Cascade);
        
        builder.Entity<MessageReaction>()
            .HasOne(r => r.User)
            .WithMany()
            .HasForeignKey(r => r.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        
        // Prevent duplicate reactions from same user with same emoji on same message
        builder.Entity<MessageReaction>()
            .HasIndex(r => new { r.MessageId, r.UserId, r.Emoji })
            .IsUnique();
        
        builder.Entity<Photo>()
            .HasQueryFilter(p => p.IsApproved);

        builder.Entity<Report>()
            .HasOne(r => r.Reporter)
            .WithMany(u => u.ReportsMade)
            .HasForeignKey(r => r.ReporterId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Entity<Report>()
            .HasOne(r => r.ReportedUser)
            .WithMany(u => u.ReportsReceived)
            .HasForeignKey(r => r.ReportedUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Entity<Report>()
            .HasOne(r => r.ResolvedBy)
            .WithMany(u => u.ReportsResolved)
            .HasForeignKey(r => r.ResolvedById)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Entity<UserBlock>()
            .HasKey(ub => ub.Id);

        builder.Entity<UserBlock>()
            .HasOne(ub => ub.Blocker)
            .WithMany(u => u.BlockedUsers)
            .HasForeignKey(ub => ub.BlockerId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Entity<UserBlock>()
            .HasOne(ub => ub.BlockedUser)
            .WithMany(u => u.BlockedByUsers)
            .HasForeignKey(ub => ub.BlockedUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Prevent duplicate blocks
        builder.Entity<UserBlock>()
            .HasIndex(ub => new { ub.BlockerId, ub.BlockedUserId })
            .IsUnique();

        builder.Entity<UserHide>()
            .HasKey(uh => uh.Id);

        builder.Entity<UserHide>()
            .HasOne(uh => uh.User)
            .WithMany(u => u.HiddenUsers)
            .HasForeignKey(uh => uh.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Entity<UserHide>()
            .HasOne(uh => uh.HiddenUser)
            .WithMany()
            .HasForeignKey(uh => uh.HiddenUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Prevent duplicate hides
        builder.Entity<UserHide>()
            .HasIndex(uh => new { uh.UserId, uh.HiddenUserId })
            .IsUnique();

        builder.Entity<UnsuspendRequest>()
            .HasKey(ur => ur.Id);

        builder.Entity<UnsuspendRequest>()
            .HasOne(ur => ur.User)
            .WithMany()
            .HasForeignKey(ur => ur.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Entity<UnsuspendRequest>()
            .HasOne(ur => ur.ReviewedBy)
            .WithMany()
            .HasForeignKey(ur => ur.ReviewedById)
            .OnDelete(DeleteBehavior.Restrict);

        // VerificationRequest configuration
        builder.Entity<VerificationRequest>()
            .HasKey(vr => vr.Id);

        builder.Entity<VerificationRequest>()
            .HasOne(vr => vr.User)
            .WithMany(u => u.VerificationRequests)
            .HasForeignKey(vr => vr.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Entity<VerificationRequest>()
            .HasOne(vr => vr.ReviewedBy)
            .WithMany()
            .HasForeignKey(vr => vr.ReviewedById)
            .OnDelete(DeleteBehavior.Restrict);
    }
}