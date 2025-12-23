using API.DTOs;
using API.Entities;
using API.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace API.Data
{
    public class ReportRepository : IReportRepository
    {
        private readonly DataContext _context;

        public ReportRepository(DataContext context)
        {
            _context = context;
        }

        public async Task<IEnumerable<ReportDto>> GetReportsAsync(string status = null)
        {
            var query = _context.Reports
                .Include(r => r.Reporter)
                .Include(r => r.ReportedUser)
                .Include(r => r.ResolvedBy)
                .AsQueryable();

            if (!string.IsNullOrEmpty(status))
            {
                var reportStatus = Enum.Parse<ReportStatus>(status, true);
                query = query.Where(r => r.Status == reportStatus);
            }

            return await query
                .OrderByDescending(r => r.Created)
                .Select(r => new ReportDto
                {
                    Id = r.Id,
                    ReporterUsername = r.Reporter.UserName,
                    ReporterId = r.ReporterId.ToString(),
                    ReportedUserUsername = r.ReportedUser.UserName,
                    ReportedUserId = r.ReportedUserId.ToString(),
                    Reason = r.Reason,
                    Description = r.Description,
                    ScreenshotUrl = r.ScreenshotUrl,
                    Status = r.Status.ToString(),
                    Created = r.Created,
                    ResolvedAt = r.ResolvedAt,
                    ResolvedByUsername = r.ResolvedBy != null ? r.ResolvedBy.UserName : null
                })
                .ToListAsync();
        }

        public async Task<ReportDto> GetReportByIdAsync(int id)
        {
            return await _context.Reports
                .Include(r => r.Reporter)
                .Include(r => r.ReportedUser)
                .Include(r => r.ResolvedBy)
                .Where(r => r.Id == id)
                .Select(r => new ReportDto
                {
                    Id = r.Id,
                    ReporterUsername = r.Reporter.UserName,
                    ReporterId = r.ReporterId.ToString(),
                    ReportedUserUsername = r.ReportedUser.UserName,
                    ReportedUserId = r.ReportedUserId.ToString(),
                    Reason = r.Reason,
                    Description = r.Description,
                    ScreenshotUrl = r.ScreenshotUrl,
                    Status = r.Status.ToString(),
                    Created = r.Created,
                    ResolvedAt = r.ResolvedAt,
                    ResolvedByUsername = r.ResolvedBy != null ? r.ResolvedBy.UserName : null
                })
                .FirstOrDefaultAsync();
        }

        public async Task<Report> CreateReportAsync(int reporterId, int reportedUserId, string reason, string description)
        {
            return await CreateReportAsync(reporterId, reportedUserId, reason, description, null, null);
        }

        public async Task<Report> CreateReportAsync(int reporterId, int reportedUserId, string reason, string description, string screenshotUrl, string screenshotPublicId)
        {
            var report = new Report
            {
                ReporterId = reporterId,
                ReportedUserId = reportedUserId,
                Reason = reason,
                Description = description,
                ScreenshotUrl = screenshotUrl,
                ScreenshotPublicId = screenshotPublicId,
                Status = ReportStatus.Pending,
                Created = DateTime.UtcNow
            };

            _context.Reports.Add(report);
            await _context.SaveChangesAsync();
            return report;
        }

        public async Task<bool> ResolveReportAsync(int reportId, int resolvedById)
        {
            var report = await _context.Reports.FindAsync(reportId);
            if (report == null) return false;

            report.Status = ReportStatus.Resolved;
            report.ResolvedAt = DateTime.UtcNow;
            report.ResolvedById = resolvedById;

            return await _context.SaveChangesAsync() > 0;
        }
    }
}

