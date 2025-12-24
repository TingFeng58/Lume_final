using API;
using API.Data;
using API.Entities;
using API.Extensions;
using API.Interfaces;
using API.Middleware;
using API.SignalR;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.

builder.Services.AddControllers().AddJsonOptions(options => 
{
    options.JsonSerializerOptions.NumberHandling = System.Text.Json.Serialization.JsonNumberHandling.AllowReadingFromString;
});
builder.Services.AddAplicationServices(builder.Configuration);
builder.Services.AddIdentityServices(builder.Configuration);

var app = builder.Build();

// Configure the HTTP request pipeline.
app.UseMiddleware<ExceptionMiddleware>();

app.UseCors(builder => builder
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()
    .WithOrigins("https://localhost:4200"));

app.UseHttpsRedirection();

app.UseAuthentication();

app.UseAuthorization();

app.MapControllers();

app.MapHub<PresenceHub>("hubs/presence");
app.MapHub<MessageHub>("hubs/message");

using var scope = app.Services.CreateScope();
var services = scope.ServiceProvider;
try
{
    var context = services.GetRequiredService<DataContext>();
    var userManager = services.GetRequiredService<UserManager<AppUser>>();
    var roleManager = services.GetRequiredService<RoleManager<AppRole>>();
    await context.Database.MigrateAsync();
    
    // Manually apply AddAdminFeatures migration if not already applied
    var logger = services.GetRequiredService<ILogger<Program>>();
    
    // CRITICAL: Add SuspendedUntil and SuspensionReason columns BEFORE any EF queries
    // This must happen immediately after MigrateAsync to prevent EF from querying non-existent columns
    // Also create UserBlocks and UserHides tables
    
    // Check if IsVerified column exists before adding it (using raw SQL to avoid EF logging)
    var connection = context.Database.GetDbConnection();
    await connection.OpenAsync();
    try
    {
        using var command = connection.CreateCommand();
        
        // Check IsVerified column
        command.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='IsVerified';";
        var isVerifiedExists = Convert.ToInt32(await command.ExecuteScalarAsync());
        
        if (isVerifiedExists == 0)
        {
            command.CommandText = "ALTER TABLE AspNetUsers ADD COLUMN IsVerified INTEGER NOT NULL DEFAULT 0;";
            await command.ExecuteNonQueryAsync();
            logger.LogInformation("Added IsVerified column to AspNetUsers table.");
        }
        else
        {
            logger.LogDebug("IsVerified column already exists. Skipping.");
        }
        
        // Check Status column
        command.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='Status';";
        var statusExists = Convert.ToInt32(await command.ExecuteScalarAsync());
        
        if (statusExists == 0)
        {
            command.CommandText = "ALTER TABLE AspNetUsers ADD COLUMN Status INTEGER NOT NULL DEFAULT 0;";
            await command.ExecuteNonQueryAsync();
            logger.LogInformation("Added Status column to AspNetUsers table.");
        }
        else
        {
            logger.LogDebug("Status column already exists. Skipping.");
        }

        // Check SuspendedUntil column
        command.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='SuspendedUntil';";
        var suspendedUntilExists = Convert.ToInt32(await command.ExecuteScalarAsync());
        
        if (suspendedUntilExists == 0)
        {
            try
            {
                command.CommandText = "ALTER TABLE AspNetUsers ADD COLUMN SuspendedUntil TEXT;";
                await command.ExecuteNonQueryAsync();
                logger.LogInformation("Added SuspendedUntil column to AspNetUsers table.");
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Failed to add SuspendedUntil column: {Message}", ex.Message);
            }
        }
        else
        {
            logger.LogDebug("SuspendedUntil column already exists. Skipping.");
        }

        // Check SuspensionReason column
        command.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='SuspensionReason';";
        var suspensionReasonExists = Convert.ToInt32(await command.ExecuteScalarAsync());
        
        if (suspensionReasonExists == 0)
        {
            try
            {
                command.CommandText = "ALTER TABLE AspNetUsers ADD COLUMN SuspensionReason TEXT;";
                await command.ExecuteNonQueryAsync();
                logger.LogInformation("Added SuspensionReason column to AspNetUsers table.");
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Failed to add SuspensionReason column: {Message}", ex.Message);
            }
        }
        else
        {
            logger.LogDebug("SuspensionReason column already exists. Skipping.");
        }

        // Check EmailNotificationsJson column
        command.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='EmailNotificationsJson';";
        var emailNotificationsExists = Convert.ToInt32(await command.ExecuteScalarAsync());
        
        if (emailNotificationsExists == 0)
        {
            try
            {
                command.CommandText = "ALTER TABLE AspNetUsers ADD COLUMN EmailNotificationsJson TEXT;";
                await command.ExecuteNonQueryAsync();
                logger.LogInformation("Added EmailNotificationsJson column to AspNetUsers table.");
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Failed to add EmailNotificationsJson column: {Message}", ex.Message);
            }
        }
        else
        {
            logger.LogDebug("EmailNotificationsJson column already exists. Skipping.");
        }

        // Check PushNotificationsJson column
        command.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='PushNotificationsJson';";
        var pushNotificationsExists = Convert.ToInt32(await command.ExecuteScalarAsync());
        
        if (pushNotificationsExists == 0)
        {
            try
            {
                command.CommandText = "ALTER TABLE AspNetUsers ADD COLUMN PushNotificationsJson TEXT;";
                await command.ExecuteNonQueryAsync();
                logger.LogInformation("Added PushNotificationsJson column to AspNetUsers table.");
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Failed to add PushNotificationsJson column: {Message}", ex.Message);
            }
        }
        else
        {
            logger.LogDebug("PushNotificationsJson column already exists. Skipping.");
        }

        // Check ThemePreference column
        command.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='ThemePreference';";
        var themePreferenceExists = Convert.ToInt32(await command.ExecuteScalarAsync());
        
        if (themePreferenceExists == 0)
        {
            try
            {
                command.CommandText = "ALTER TABLE AspNetUsers ADD COLUMN ThemePreference TEXT DEFAULT 'system';";
                await command.ExecuteNonQueryAsync();
                logger.LogInformation("Added ThemePreference column to AspNetUsers table.");
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Failed to add ThemePreference column: {Message}", ex.Message);
            }
        }
        else
        {
            logger.LogDebug("ThemePreference column already exists. Skipping.");
        }
        
        // Verify columns were added successfully
        command.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='SuspendedUntil';";
        var verifySuspendedUntil = Convert.ToInt32(await command.ExecuteScalarAsync());
        command.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='SuspensionReason';";
        var verifySuspensionReason = Convert.ToInt32(await command.ExecuteScalarAsync());
        
        if (verifySuspendedUntil == 0 || verifySuspensionReason == 0)
        {
            logger.LogWarning("Warning: SuspendedUntil or SuspensionReason columns may not have been added successfully. SuspendedUntil exists: {SuspendedUntil}, SuspensionReason exists: {SuspensionReason}", 
                verifySuspendedUntil > 0, verifySuspensionReason > 0);
        }
        else
        {
            logger.LogInformation("Verified: SuspendedUntil and SuspensionReason columns exist in database.");
        }
    }
        finally
        {
            await connection.CloseAsync();
        }
        
        // Add PhotoUrl and PublicId columns to Messages table if they don't exist
        try
        {
            var msgConnection = context.Database.GetDbConnection();
            await msgConnection.OpenAsync();
            using var msgCommand = msgConnection.CreateCommand();
            
            // Check PhotoUrl column
            msgCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('Messages') WHERE name='PhotoUrl';";
            var photoUrlExists = Convert.ToInt32(await msgCommand.ExecuteScalarAsync());
            if (photoUrlExists == 0)
            {
                msgCommand.CommandText = "ALTER TABLE Messages ADD COLUMN PhotoUrl TEXT;";
                await msgCommand.ExecuteNonQueryAsync();
                logger.LogInformation("Added PhotoUrl column to Messages table.");
            }
            else
            {
                logger.LogDebug("PhotoUrl column already exists in Messages table. Skipping.");
            }
            
            // Check PublicId column
            msgCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('Messages') WHERE name='PublicId';";
            var publicIdExists = Convert.ToInt32(await msgCommand.ExecuteScalarAsync());
            if (publicIdExists == 0)
            {
                msgCommand.CommandText = "ALTER TABLE Messages ADD COLUMN PublicId TEXT;";
                await msgCommand.ExecuteNonQueryAsync();
                logger.LogInformation("Added PublicId column to Messages table.");
            }
            else
            {
                logger.LogDebug("PublicId column already exists in Messages table. Skipping.");
            }
            
            await msgConnection.CloseAsync();
        }
        catch (Microsoft.Data.Sqlite.SqliteException ex)
        {
            logger.LogWarning(ex, "Error adding columns to Messages table: {Message}", ex.Message);
        }
        
        // Add DateAdded column to Photos table if it doesn't exist
            try
            {
                var photoConnection = context.Database.GetDbConnection();
                await photoConnection.OpenAsync();
                using var photoCommand = photoConnection.CreateCommand();
                
                // Check DateAdded column
                photoCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('Photos') WHERE name='DateAdded';";
                var dateAddedExists = Convert.ToInt32(await photoCommand.ExecuteScalarAsync());
                if (dateAddedExists == 0)
                {
                    photoCommand.CommandText = "ALTER TABLE Photos ADD COLUMN DateAdded TEXT;";
                    await photoCommand.ExecuteNonQueryAsync();
                    photoCommand.CommandText = "UPDATE Photos SET DateAdded = datetime('now') WHERE DateAdded IS NULL;";
                    await photoCommand.ExecuteNonQueryAsync();
                    logger.LogInformation("Added DateAdded column to Photos table.");
                }

                // Check FaceSimilarityScore column
                photoCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('Photos') WHERE name='FaceSimilarityScore';";
                var scoreExists = Convert.ToInt32(await photoCommand.ExecuteScalarAsync());
                if (scoreExists == 0)
                {
                    photoCommand.CommandText = "ALTER TABLE Photos ADD COLUMN FaceSimilarityScore REAL;";
                    await photoCommand.ExecuteNonQueryAsync();
                    logger.LogInformation("Added FaceSimilarityScore column to Photos table.");
                }

                // Check VerificationStatus column
                photoCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('Photos') WHERE name='VerificationStatus';";
                var verificationStatusExists = Convert.ToInt32(await photoCommand.ExecuteScalarAsync());
                if (verificationStatusExists == 0)
                {
                    photoCommand.CommandText = "ALTER TABLE Photos ADD COLUMN VerificationStatus TEXT;";
                    await photoCommand.ExecuteNonQueryAsync();
                    logger.LogInformation("Added VerificationStatus column to Photos table.");
                }

                // Check HasFaceDetected column
                photoCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('Photos') WHERE name='HasFaceDetected';";
                var hasFaceExists = Convert.ToInt32(await photoCommand.ExecuteScalarAsync());
                if (hasFaceExists == 0)
                {
                    photoCommand.CommandText = "ALTER TABLE Photos ADD COLUMN HasFaceDetected INTEGER NOT NULL DEFAULT 0;";
                    await photoCommand.ExecuteNonQueryAsync();
                    logger.LogInformation("Added HasFaceDetected column to Photos table.");
                }
                
                await photoConnection.CloseAsync();
            }
            catch (Microsoft.Data.Sqlite.SqliteException ex)
            {
                logger.LogWarning(ex, "Error adding columns to Photos table: {Message}", ex.Message);
            }
        
        // Create Reports table if it doesn't exist
    try
    {
        await context.Database.ExecuteSqlRawAsync(@"
            CREATE TABLE IF NOT EXISTS Reports (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                ReporterId INTEGER NOT NULL,
                ReportedUserId INTEGER NOT NULL,
                Reason TEXT,
                Description TEXT,
                Status INTEGER NOT NULL,
                Created TEXT NOT NULL,
                ResolvedAt TEXT,
                ResolvedById INTEGER,
                FOREIGN KEY (ReporterId) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT,
                FOREIGN KEY (ReportedUserId) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT,
                FOREIGN KEY (ResolvedById) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT
            );
            CREATE INDEX IF NOT EXISTS IX_Reports_ReportedUserId ON Reports(ReportedUserId);
            CREATE INDEX IF NOT EXISTS IX_Reports_ReporterId ON Reports(ReporterId);
            CREATE INDEX IF NOT EXISTS IX_Reports_ResolvedById ON Reports(ResolvedById);
        ");
        logger.LogInformation("Ensured Reports table exists.");
    }
    catch (Microsoft.Data.Sqlite.SqliteException ex)
    {
        logger.LogWarning(ex, "Error creating Reports table: {Message}", ex.Message);
    }
    
    // Create UserBlocks table if it doesn't exist
    try
    {
        await context.Database.ExecuteSqlRawAsync(@"
            CREATE TABLE IF NOT EXISTS UserBlocks (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                BlockerId INTEGER NOT NULL,
                BlockedUserId INTEGER NOT NULL,
                CreatedAt TEXT NOT NULL,
                FOREIGN KEY (BlockerId) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT,
                FOREIGN KEY (BlockedUserId) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT
            );
            CREATE INDEX IF NOT EXISTS IX_UserBlocks_BlockerId ON UserBlocks(BlockerId);
            CREATE INDEX IF NOT EXISTS IX_UserBlocks_BlockedUserId ON UserBlocks(BlockedUserId);
            CREATE UNIQUE INDEX IF NOT EXISTS IX_UserBlocks_BlockerId_BlockedUserId ON UserBlocks(BlockerId, BlockedUserId);
        ");
        logger.LogInformation("Ensured UserBlocks table exists.");
    }
    catch (Microsoft.Data.Sqlite.SqliteException ex)
    {
        logger.LogWarning(ex, "Error creating UserBlocks table: {Message}", ex.Message);
    }
    
    // Create UserHides table if it doesn't exist
    try
    {
        await context.Database.ExecuteSqlRawAsync(@"
            CREATE TABLE IF NOT EXISTS UserHides (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                UserId INTEGER NOT NULL,
                HiddenUserId INTEGER NOT NULL,
                CreatedAt TEXT NOT NULL,
                FOREIGN KEY (UserId) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT,
                FOREIGN KEY (HiddenUserId) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT
            );
            CREATE INDEX IF NOT EXISTS IX_UserHides_UserId ON UserHides(UserId);
            CREATE INDEX IF NOT EXISTS IX_UserHides_HiddenUserId ON UserHides(HiddenUserId);
            CREATE UNIQUE INDEX IF NOT EXISTS IX_UserHides_UserId_HiddenUserId ON UserHides(UserId, HiddenUserId);
        ");
        logger.LogInformation("Ensured UserHides table exists.");
    }
    catch (Microsoft.Data.Sqlite.SqliteException ex)
    {
        logger.LogWarning(ex, "Error creating UserHides table: {Message}", ex.Message);
    }
    
        // Create UnsuspendRequests table if it doesn't exist
        try
        {
            await context.Database.ExecuteSqlRawAsync(@"
                CREATE TABLE IF NOT EXISTS UnsuspendRequests (
                    Id INTEGER PRIMARY KEY AUTOINCREMENT,
                    UserId INTEGER NOT NULL,
                    Reason TEXT NOT NULL,
                    RequestedAt TEXT NOT NULL,
                    Status INTEGER NOT NULL DEFAULT 0,
                    ReviewedById INTEGER,
                    ReviewedAt TEXT,
                    ReviewNotes TEXT,
                    FOREIGN KEY (UserId) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT,
                    FOREIGN KEY (ReviewedById) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT
                );
                CREATE INDEX IF NOT EXISTS IX_UnsuspendRequests_UserId ON UnsuspendRequests(UserId);
                CREATE INDEX IF NOT EXISTS IX_UnsuspendRequests_Status ON UnsuspendRequests(Status);
            ");
            logger.LogInformation("Ensured UnsuspendRequests table exists.");
        }
        catch (Microsoft.Data.Sqlite.SqliteException ex)
        {
            logger.LogWarning(ex, "Error creating UnsuspendRequests table: {Message}", ex.Message);
        }

        // Add PhotoUrl and PublicId columns to Messages table if they don't exist
        try
        {
            await connection.OpenAsync();
            using var msgCommand = connection.CreateCommand();
            
            // Check PhotoUrl column
            msgCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('Messages') WHERE name='PhotoUrl';";
            var photoUrlExists = Convert.ToInt32(await msgCommand.ExecuteScalarAsync());
            if (photoUrlExists == 0)
            {
                msgCommand.CommandText = "ALTER TABLE Messages ADD COLUMN PhotoUrl TEXT;";
                await msgCommand.ExecuteNonQueryAsync();
                logger.LogInformation("Added PhotoUrl column to Messages table.");
            }
            else
            {
                logger.LogDebug("PhotoUrl column already exists in Messages table. Skipping.");
            }
            
            // Check PublicId column
            msgCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('Messages') WHERE name='PublicId';";
            var publicIdExists = Convert.ToInt32(await msgCommand.ExecuteScalarAsync());
            if (publicIdExists == 0)
            {
                msgCommand.CommandText = "ALTER TABLE Messages ADD COLUMN PublicId TEXT;";
                await msgCommand.ExecuteNonQueryAsync();
                logger.LogInformation("Added PublicId column to Messages table.");
            }
            else
            {
                logger.LogDebug("PublicId column already exists in Messages table. Skipping.");
            }
            
            await connection.CloseAsync();
        }
        catch (Microsoft.Data.Sqlite.SqliteException ex)
        {
            logger.LogWarning(ex, "Error adding columns to Messages table: {Message}", ex.Message);
            try
            {
                await connection.CloseAsync();
            }
            catch { }
        }
    
    await context.Database.ExecuteSqlRawAsync("DELETE FROM [Connections]");
    await Seed.SeedUsers(context, userManager, roleManager);
    
    // Initialize matchmaking model
    try
    {
        var matchmakingService = services.GetRequiredService<IMatchmakingService>();
        var matchmakingLogger = services.GetRequiredService<ILogger<Program>>();
        
        // Try to load existing model
        var modelPath = Path.Combine(Directory.GetCurrentDirectory(), "Models", "matchmaking-model.zip");
        var modelLoaded = await matchmakingService.LoadModelAsync(modelPath);
        
        if (!modelLoaded)
        {
            matchmakingLogger.LogInformation("No existing model found. Training new model...");
            // Train model if we have enough users (at least 10)
            var userCount = await context.Users
                .Where(u => u.EnableDiscovery && u.Status == UserStatus.Active)
                .CountAsync();
            
            if (userCount >= 10)
            {
                await matchmakingService.TrainModelAsync();
                matchmakingLogger.LogInformation("Matchmaking model trained successfully.");
            }
            else
            {
                matchmakingLogger.LogInformation($"Not enough users for training ({userCount}). Need at least 10 users.");
            }
        }
        else
        {
            matchmakingLogger.LogInformation("Matchmaking model loaded successfully.");
        }
    }
    catch (Exception ex)
    {
        var matchmakingLogger = services.GetRequiredService<ILogger<Program>>();
        matchmakingLogger.LogWarning(ex, "Error initializing matchmaking model. Continuing without ML-based matching.");
    }
    
    // Auto-reactivate expired suspensions (only if SuspendedUntil column exists)
    try
    {
        // Check if SuspendedUntil column exists before querying
        var connection2 = context.Database.GetDbConnection();
        await connection2.OpenAsync();
        bool columnExists = false;
        try
        {
            using var checkCommand = connection2.CreateCommand();
            checkCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='SuspendedUntil';";
            columnExists = Convert.ToInt32(await checkCommand.ExecuteScalarAsync()) > 0;
        }
        finally
        {
            await connection2.CloseAsync();
        }
        
        if (!columnExists)
        {
            logger.LogDebug("SuspendedUntil column does not exist yet. Skipping auto-reactivation.");
        }
        else
        {
            var suspendedUsers = await context.Users
                .Where(u => u.Status == UserStatus.Suspended && 
                           u.SuspendedUntil.HasValue && 
                           u.SuspendedUntil.Value <= DateTime.UtcNow)
                .ToListAsync();
            
            if (suspendedUsers.Any())
            {
                foreach (var user in suspendedUsers)
                {
                    user.Status = UserStatus.Active;
                    user.SuspendedUntil = null;
                    user.SuspensionReason = null;
                }
                
                await context.SaveChangesAsync();
                logger.LogInformation($"Auto-reactivated {suspendedUsers.Count} suspended users whose suspension period expired.");
            }
        }
    }
    catch (Exception ex)
    {
        logger.LogWarning(ex, "Error auto-reactivating suspended users.");
    }
    
    // Auto-verify existing users and add email verification columns
    try
    {
        var connection3 = context.Database.GetDbConnection();
        await connection3.OpenAsync();
        using var verifyCommand = connection3.CreateCommand();
        
        // First, add EmailVerificationCode column if it doesn't exist
        verifyCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='EmailVerificationCode';";
        var codeExists = Convert.ToInt32(await verifyCommand.ExecuteScalarAsync());
        if (codeExists == 0)
        {
            verifyCommand.CommandText = "ALTER TABLE AspNetUsers ADD COLUMN EmailVerificationCode TEXT;";
            await verifyCommand.ExecuteNonQueryAsync();
            logger.LogInformation("Added EmailVerificationCode column to AspNetUsers table.");
        }
        
        // Add EmailVerificationCodeExpiry column if it doesn't exist
        verifyCommand.CommandText = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='EmailVerificationCodeExpiry';";
        var expiryExists = Convert.ToInt32(await verifyCommand.ExecuteScalarAsync());
        if (expiryExists == 0)
        {
            verifyCommand.CommandText = "ALTER TABLE AspNetUsers ADD COLUMN EmailVerificationCodeExpiry TEXT;";
            await verifyCommand.ExecuteNonQueryAsync();
            logger.LogInformation("Added EmailVerificationCodeExpiry column to AspNetUsers table.");
        }
        
        // Auto-verify all existing users who have EmailConfirmed = 0
        // This is to ensure users created before email verification was enforced can still login
        verifyCommand.CommandText = "UPDATE AspNetUsers SET EmailConfirmed = 1 WHERE EmailConfirmed = 0;";
        var rowsAffected = await verifyCommand.ExecuteNonQueryAsync();
        if (rowsAffected > 0)
        {
            logger.LogInformation($"Auto-verified {rowsAffected} existing users (set EmailConfirmed = 1).");
        }
        
        await connection3.CloseAsync();
    }
    catch (Exception ex)
    {
        logger.LogWarning(ex, "Error in auto-verify existing users routine.");
    }
}
catch (Exception ex)
{
    var logger = services.GetRequiredService<ILogger<Program>>();
    logger.LogError(ex, "An error occured during migration.");
}

// Background service to check and reactivate suspended users periodically
app.Services.CreateScope().ServiceProvider.GetRequiredService<ILogger<Program>>()
    .LogInformation("Starting background task for auto-reactivation of suspended users.");

// Run auto-reactivation check every hour
var autoReactivationTask = Task.Run(async () =>
{
    while (true)
    {
        try
        {
            await Task.Delay(TimeSpan.FromHours(1));
            
            using var scope = app.Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<DataContext>();
            var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
            
            var suspendedUsers = await context.Users
                .Where(u => u.Status == UserStatus.Suspended && 
                           u.SuspendedUntil.HasValue && 
                           u.SuspendedUntil.Value <= DateTime.UtcNow)
                .ToListAsync();
            
            if (suspendedUsers.Any())
            {
                foreach (var user in suspendedUsers)
                {
                    user.Status = UserStatus.Active;
                    user.SuspendedUntil = null;
                    user.SuspensionReason = null;
                }
                
                await context.SaveChangesAsync();
                logger.LogInformation($"Auto-reactivated {suspendedUsers.Count} suspended users.");
            }
        }
        catch (Exception ex)
        {
            // Log error but continue running
            var logger = app.Services.CreateScope().ServiceProvider.GetRequiredService<ILogger<Program>>();
            logger.LogError(ex, "Error in auto-reactivation background task.");
        }
    }
});

app.Run();
