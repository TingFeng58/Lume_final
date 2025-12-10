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

builder.Services.AddControllers();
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
    }
    finally
    {
        await connection.CloseAsync();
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
    
    await context.Database.ExecuteSqlRawAsync("DELETE FROM [Connections]");
    await Seed.SeedUsers(userManager, roleManager);
    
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
}
catch (Exception ex)
{
    var logger = services.GetRequiredService<ILogger>();
    logger.LogError(ex, "An error occured during migration.");
}

app.Run();
