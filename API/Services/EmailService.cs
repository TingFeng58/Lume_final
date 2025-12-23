using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace API.Services
{
    public interface IEmailService
    {
        Task<bool> SendVerificationEmailAsync(string email, string verificationToken, string username, string verificationCode = null);
        Task<bool> SendPasswordResetEmailAsync(string email, string resetToken, string username);
        Task<bool> SendNewMatchEmailAsync(string recipientEmail, string recipientName, string matcherName, string matcherPhotoUrl);
        Task<bool> SendNewMessageEmailAsync(string recipientEmail, string recipientName, string senderName, string messagePreview);
        bool IsEmailConfigured();
    }

    public class EmailService : IEmailService
    {
        private readonly IConfiguration _config;
        private readonly ILogger<EmailService> _logger;
        private readonly string _smtpServer;
        private readonly int _smtpPort;
        private readonly string _smtpUsername;
        private readonly string _smtpPassword;
        private readonly string _fromEmail;
        private readonly string _fromName;

        public EmailService(IConfiguration config, ILogger<EmailService> logger)
        {
            _config = config;
            _logger = logger;
            
            // Check environment variables first, then fall back to configuration
            _smtpServer = Environment.GetEnvironmentVariable("SMTP_SERVER") 
                ?? _config["EmailSettings:SmtpServer"] 
                ?? "smtp.gmail.com";
            
            var smtpPortStr = Environment.GetEnvironmentVariable("SMTP_PORT") 
                ?? _config["EmailSettings:SmtpPort"] 
                ?? "587";
            _smtpPort = int.TryParse(smtpPortStr, out var port) ? port : 587;
            
            _smtpUsername = Environment.GetEnvironmentVariable("SMTP_USERNAME") 
                ?? _config["EmailSettings:SmtpUsername"] 
                ?? "";
            
            _smtpPassword = Environment.GetEnvironmentVariable("SMTP_PASSWORD") 
                ?? _config["EmailSettings:SmtpPassword"] 
                ?? "";
            
            _fromEmail = Environment.GetEnvironmentVariable("SMTP_FROM_EMAIL") 
                ?? _config["EmailSettings:FromEmail"] 
                ?? _smtpUsername;
            
            _fromName = Environment.GetEnvironmentVariable("SMTP_FROM_NAME") 
                ?? _config["EmailSettings:FromName"] 
                ?? "Dating App";
        }

        public bool IsEmailConfigured()
        {
            return !string.IsNullOrEmpty(_smtpUsername) && !string.IsNullOrEmpty(_smtpPassword);
        }

        public async Task<bool> SendVerificationEmailAsync(string email, string verificationToken, string username, string verificationCode = null)
        {
            try
            {
                if (!IsEmailConfigured())
                {
                    _logger.LogWarning("Email service is not configured. SMTP credentials are missing.");
                    return false;
                }

                // Removed URL link generation logic as we are moving to OTP only
                
                // Build verification code section
                var codeSection = !string.IsNullOrEmpty(verificationCode) 
                    ? $@"
                        <div style='background-color: #f0f0f0; padding: 20px; border-radius: 10px; margin: 20px 0; text-align: center;'>
                            <p style='font-size: 14px; color: #666; margin-bottom: 15px;'>Your confirmation code is:</p>
                            <p style='font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #333; margin: 10px 0; background-color: #fff; display: inline-block; padding: 10px 20px; border-radius: 5px; border: 1px solid #ddd;'>{verificationCode}</p>
                            <p style='font-size: 12px; color: #888; margin-top: 15px;'>This code expires in 24 hours</p>
                        </div>"
                    : "<p>Please contact support as no verification code was generated.</p>";

                var mailMessage = new MailMessage
                {
                    From = new MailAddress(_fromEmail, _fromName),
                    Subject = "Verify Your Email Address - Lumé",
                    Body = $@"
                        <html>
                        <body style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;'>
                            <div style='background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center;'>
                                <h1 style='color: white; margin: 0;'><i class='fas fa-dove me-2'></i> Lumé</h1>
                            </div>
                            <div style='padding: 30px;'>
                                <h2 style='color: #333; text-align: center;'>Verify Your Email Address</h2>
                                <p>Hello <strong>{username}</strong>,</p>
                                <p>Thank you for signing up for Lumé! Please enter the following code in the app to verify your email address and complete your registration.</p>
                                
                                {codeSection}
                                
                                <p style='text-align: center; color: #666; font-size: 14px; margin-top: 30px;'>
                                    If you didn't create an account, you can safely ignore this email.
                                </p>
                                
                                <hr style='margin: 30px 0; border: none; border-top: 1px solid #eee;'>
                                <p style='font-size: 12px; color: #aaa; text-align: center;'>
                                    &copy; {DateTime.Now.Year} Lumé Dating App. All rights reserved.
                                </p>
                            </div>
                        </body>
                        </html>",
                    IsBodyHtml = true
                };

                mailMessage.To.Add(email);

                using var smtpClient = new SmtpClient(_smtpServer, _smtpPort)
                {
                    EnableSsl = true,
                    Credentials = new NetworkCredential(_smtpUsername, _smtpPassword),
                    DeliveryMethod = SmtpDeliveryMethod.Network,
                    Timeout = 30000 // 30 seconds timeout
                };

                _logger.LogInformation($"Attempting to send verification email to {email} via {_smtpServer}:{_smtpPort}");
                await smtpClient.SendMailAsync(mailMessage);
                _logger.LogInformation($"Verification email sent successfully to {email}");
                return true;
            }
            catch (SmtpException ex)
            {
                _logger.LogError(ex, "SMTP error sending verification email to {Email}: {Message}", email, ex.Message);
                return false;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending verification email to {Email}: {Message}", email, ex.Message);
                return false;
            }
        }

        public async Task<bool> SendPasswordResetEmailAsync(string email, string resetToken, string username)
        {
            try
            {
                if (!IsEmailConfigured())
                {
                    _logger.LogWarning("Email service is not configured. SMTP credentials are missing.");
                    return false;
                }

                var baseUrl = Environment.GetEnvironmentVariable("APP_BASE_URL") 
                    ?? _config["AppSettings:BaseUrl"] 
                    ?? "https://localhost:4200";
                
                // resetToken is already URL-encoded from AccountController, so we use it directly
                // Email should be URL-encoded for the URL
                var encodedEmail = WebUtility.UrlEncode(email);
                var resetUrl = $"{baseUrl}/reset-password?token={resetToken}&email={encodedEmail}";

                var mailMessage = new MailMessage
                {
                    From = new MailAddress(_fromEmail, _fromName),
                    Subject = "Reset Your Password",
                    Body = $@"
                        <html>
                        <body style='font-family: Arial, sans-serif;'>
                            <h2>Password Reset Request</h2>
                            <p>Hello {username},</p>
                            <p>You requested to reset your password. Click the link below to reset it:</p>
                            <p><a href='{resetUrl}' style='background-color: #4CAF50; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;'>Reset Password</a></p>
                            <p>Or copy and paste this URL into your browser:</p>
                            <p style='word-break: break-all;'>{resetUrl}</p>
                            <p>This link will expire in 1 hour.</p>
                            <p>If you didn't request a password reset, please ignore this email.</p>
                            <br>
                            <p>Best regards,<br>Dating App Team</p>
                        </body>
                        </html>",
                    IsBodyHtml = true
                };

                mailMessage.To.Add(email);

                using var smtpClient = new SmtpClient(_smtpServer, _smtpPort)
                {
                    EnableSsl = true,
                    Credentials = new NetworkCredential(_smtpUsername, _smtpPassword),
                    DeliveryMethod = SmtpDeliveryMethod.Network,
                    Timeout = 30000 // 30 seconds timeout
                };

                _logger.LogInformation($"Attempting to send password reset email to {email} via {_smtpServer}:{_smtpPort}");
                await smtpClient.SendMailAsync(mailMessage);
                _logger.LogInformation($"Password reset email sent successfully to {email}");
                return true;
            }
            catch (SmtpException ex)
            {
                _logger.LogError(ex, "SMTP error sending password reset email to {Email}: {Message}", email, ex.Message);
                return false;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending password reset email to {Email}: {Message}", email, ex.Message);
                return false;
            }
        }

        public async Task<bool> SendNewMatchEmailAsync(string recipientEmail, string recipientName, string matcherName, string matcherPhotoUrl)
        {
            try
            {
                if (!IsEmailConfigured())
                {
                    _logger.LogWarning("Email service is not configured. Skipping new match email.");
                    return false;
                }

                var baseUrl = Environment.GetEnvironmentVariable("APP_BASE_URL") 
                    ?? _config["AppSettings:BaseUrl"] 
                    ?? "https://localhost:4200";

                var mailMessage = new MailMessage
                {
                    From = new MailAddress(_fromEmail, _fromName),
                    Subject = $"💕 You have a new match on Lumé!",
                    Body = $@"
                        <html>
                        <body style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #f5f5f5;'>
                            <div style='background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center;'>
                                <h1 style='color: white; margin: 0;'>💕 It's a Match!</h1>
                            </div>
                            <div style='padding: 30px; background: white;'>
                                <h2 style='color: #333; text-align: center;'>Congratulations, {recipientName}! 🎉</h2>
                                <p style='text-align: center; font-size: 16px; color: #666;'>
                                    You and <strong style='color: #764ba2;'>{matcherName}</strong> have liked each other!
                                </p>
                                <p style='text-align: center; color: #888;'>
                                    Start a conversation and see where it goes.
                                </p>
                                <p style='text-align: center; margin-top: 30px;'>
                                    <a href='{baseUrl}/messages' style='background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 15px 40px; text-decoration: none; border-radius: 25px; display: inline-block; font-weight: bold; font-size: 16px;'>
                                        Say Hello 👋
                                    </a>
                                </p>
                                <hr style='margin: 30px 0; border: none; border-top: 1px solid #eee;'>
                                <p style='font-size: 12px; color: #aaa; text-align: center;'>
                                    You received this email because you have email notifications enabled.<br>
                                    <a href='{baseUrl}/settings' style='color: #764ba2;'>Manage your notification preferences</a>
                                </p>
                            </div>
                        </body>
                        </html>",
                    IsBodyHtml = true
                };

                mailMessage.To.Add(recipientEmail);

                using var smtpClient = new SmtpClient(_smtpServer, _smtpPort)
                {
                    EnableSsl = true,
                    Credentials = new NetworkCredential(_smtpUsername, _smtpPassword),
                    DeliveryMethod = SmtpDeliveryMethod.Network,
                    Timeout = 30000
                };

                _logger.LogInformation($"Sending new match notification email to {recipientEmail}");
                await smtpClient.SendMailAsync(mailMessage);
                _logger.LogInformation($"New match email sent successfully to {recipientEmail}");
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending new match email to {Email}: {Message}", recipientEmail, ex.Message);
                return false;
            }
        }

        public async Task<bool> SendNewMessageEmailAsync(string recipientEmail, string recipientName, string senderName, string messagePreview)
        {
            try
            {
                if (!IsEmailConfigured())
                {
                    _logger.LogWarning("Email service is not configured. Skipping new message email.");
                    return false;
                }

                var baseUrl = Environment.GetEnvironmentVariable("APP_BASE_URL") 
                    ?? _config["AppSettings:BaseUrl"] 
                    ?? "https://localhost:4200";

                // Truncate message preview for email
                var preview = messagePreview.Length > 50 ? messagePreview.Substring(0, 50) + "..." : messagePreview;

                var mailMessage = new MailMessage
                {
                    From = new MailAddress(_fromEmail, _fromName),
                    Subject = $"💬 New message from {senderName} on Lumé",
                    Body = $@"
                        <html>
                        <body style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #f5f5f5;'>
                            <div style='background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center;'>
                                <h1 style='color: white; margin: 0;'>💬 New Message</h1>
                            </div>
                            <div style='padding: 30px; background: white;'>
                                <h2 style='color: #333;'>Hi {recipientName}!</h2>
                                <p style='font-size: 16px; color: #666;'>
                                    <strong style='color: #764ba2;'>{senderName}</strong> sent you a message:
                                </p>
                                <div style='background: #f9f9f9; border-left: 4px solid #764ba2; padding: 15px 20px; margin: 20px 0; border-radius: 0 8px 8px 0;'>
                                    <p style='margin: 0; color: #555; font-style: italic;'>""{preview}""</p>
                                </div>
                                <p style='text-align: center; margin-top: 30px;'>
                                    <a href='{baseUrl}/messages' style='background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 15px 40px; text-decoration: none; border-radius: 25px; display: inline-block; font-weight: bold; font-size: 16px;'>
                                        Read Message
                                    </a>
                                </p>
                                <hr style='margin: 30px 0; border: none; border-top: 1px solid #eee;'>
                                <p style='font-size: 12px; color: #aaa; text-align: center;'>
                                    You received this email because you have email notifications enabled.<br>
                                    <a href='{baseUrl}/settings' style='color: #764ba2;'>Manage your notification preferences</a>
                                </p>
                            </div>
                        </body>
                        </html>",
                    IsBodyHtml = true
                };

                mailMessage.To.Add(recipientEmail);

                using var smtpClient = new SmtpClient(_smtpServer, _smtpPort)
                {
                    EnableSsl = true,
                    Credentials = new NetworkCredential(_smtpUsername, _smtpPassword),
                    DeliveryMethod = SmtpDeliveryMethod.Network,
                    Timeout = 30000
                };

                _logger.LogInformation($"Sending new message notification email to {recipientEmail}");
                await smtpClient.SendMailAsync(mailMessage);
                _logger.LogInformation($"New message email sent successfully to {recipientEmail}");
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending new message email to {Email}: {Message}", recipientEmail, ex.Message);
                return false;
            }
        }
    }
}



