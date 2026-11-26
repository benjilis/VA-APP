using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ProjectManagement.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/me")]
public sealed class MeController : ControllerBase
{
    public sealed record MeResponse(string ObjectId, string TenantId, string Name, string Email, IReadOnlyList<string> Roles);

    [HttpGet]
    public ActionResult<MeResponse> Get() => new MeResponse(
        User.FindFirst("oid")?.Value ?? string.Empty,
        User.FindFirst("tid")?.Value ?? string.Empty,
        User.FindFirst("name")?.Value ?? string.Empty,
        User.FindFirst("preferred_username")?.Value ?? string.Empty,
        User.Claims.Where(c => c.Type == ClaimTypes.Role).Select(c => c.Value).ToList());
}
