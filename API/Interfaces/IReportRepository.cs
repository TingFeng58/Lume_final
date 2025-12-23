using API.DTOs;
using API.Entities;

namespace API.Interfaces
{
    public interface IReportRepository
    {
        Task<IEnumerable<ReportDto>> GetReportsAsync(string status = null);
        Task<ReportDto> GetReportByIdAsync(int id);
        Task<Report> CreateReportAsync(int reporterId, int reportedUserId, string reason, string description);
        Task<Report> CreateReportAsync(int reporterId, int reportedUserId, string reason, string description, string screenshotUrl, string screenshotPublicId);
        Task<bool> ResolveReportAsync(int reportId, int resolvedById);
    }
}

