"""Certificats de réussite (R6) : émission à l'achèvement d'un cours, consultation, vérification
publique et PDF (docs/API.md, section 3)."""

import io
import secrets
import uuid
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import ApiError, not_found
from app.core.ids import new_id
from app.modules.catalog.models import Course, Lesson
from app.modules.catalog.service import public_user_out
from app.modules.identity.models import User, UserRole
from app.modules.learning.models import Certificate, certificate_number_seq
from app.modules.learning.schemas import (
    CertificateCourseOut,
    CertificateDetailOut,
    CertificateOut,
    CertificateVerificationOut,
)

# Suffixe aléatoire sans caractères ambigus (ni 0/O, ni 1/I/L) : 31⁶, près de 900 millions de
# possibilités par numéro, donc un code ne se devine pas à partir de la séquence (page publique
# de vérification). Les codes émis avant l'ajout du suffixe restent valables tels quels.
CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
CODE_SUFFIX_LENGTH = 6


def certificate_code(number: int, issued: datetime, suffix: str | None = None) -> str:
    """LH-AAAA-NNNNN-XXXXXX : année d'émission, numéro de séquence, suffixe aléatoire."""
    if suffix is None:
        suffix = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_SUFFIX_LENGTH))
    return f"LH-{issued.year}-{number:05d}-{suffix}"


async def issue_certificate(db: AsyncSession, user: User, course: Course, now: datetime) -> Certificate:
    """Un seul certificat par apprenant et par cours, même après un décochage (R6) : le certificat
    existant est renvoyé tel quel."""
    existing = await db.scalar(
        select(Certificate).where(Certificate.user_id == user.id, Certificate.course_id == course.id)
    )
    if existing is not None:
        return existing
    number = int(await db.scalar(select(certificate_number_seq.next_value())) or 0)
    await db.execute(
        insert(Certificate)
        .values(
            id=new_id(),
            user_id=user.id,
            course_id=course.id,
            number=number,
            code=certificate_code(number, now),
            issued_at=now,
        )
        .on_conflict_do_nothing(index_elements=[Certificate.user_id, Certificate.course_id])
    )
    certificate = await db.scalar(
        select(Certificate).where(Certificate.user_id == user.id, Certificate.course_id == course.id)
    )
    if certificate is None:  # impossible : la ligne vient d'être créée ou existait
        raise ApiError("internal_error", 500)
    return certificate


async def _course_minutes(db: AsyncSession, course_id: uuid.UUID) -> int:
    total = await db.scalar(
        select(func.coalesce(func.sum(Lesson.duration_min), 0)).where(Lesson.course_id == course_id)
    )
    return int(total or 0)


async def _summary(db: AsyncSession, certificate: Certificate) -> tuple[CertificateOut, Course]:
    course = await db.get(Course, certificate.course_id)
    instructor = await db.get(User, course.instructor_id) if course else None
    if course is None or instructor is None:  # clés étrangères RESTRICT : impossible
        raise not_found("Certificat")
    return (
        CertificateOut(
            id=certificate.id,
            code=certificate.code,
            issued_at=certificate.issued_at,
            revoked=certificate.revoked_at is not None,
            course=CertificateCourseOut(id=course.id, title=course.title),
            instructor=public_user_out(instructor),
            duration_min=await _course_minutes(db, course.id),
        ),
        course,
    )


async def list_certificates(db: AsyncSession, user: User) -> list[CertificateOut]:
    certificates = await db.scalars(
        select(Certificate)
        .where(Certificate.user_id == user.id)
        .order_by(Certificate.issued_at.desc(), Certificate.id)
    )
    return [(await _summary(db, c))[0] for c in certificates]


async def _owned(db: AsyncSession, certificate_id: uuid.UUID, viewer: User) -> Certificate:
    """Propriétaire ou admin ; sinon 404, sans révéler l'existence du certificat."""
    certificate = await db.get(Certificate, certificate_id)
    if certificate is None or (certificate.user_id != viewer.id and viewer.role is not UserRole.ADMIN):
        raise not_found("Certificat")
    return certificate


def verify_url(code: str) -> str:
    return f"{get_settings().frontend_url.rstrip('/')}/verify/{code}"


async def get_certificate(db: AsyncSession, certificate_id: uuid.UUID, viewer: User) -> CertificateDetailOut:
    certificate = await _owned(db, certificate_id, viewer)
    summary, _ = await _summary(db, certificate)
    holder = await db.get(User, certificate.user_id)
    if holder is None:
        raise not_found("Certificat")
    return CertificateDetailOut(
        **summary.model_dump(), holder=public_user_out(holder), verify_url=verify_url(certificate.code)
    )


async def verify(db: AsyncSession, code: str) -> CertificateVerificationOut:
    certificate = await db.scalar(select(Certificate).where(Certificate.code == code.strip().upper()))
    if certificate is None:
        raise not_found("Certificat")
    holder = await db.get(User, certificate.user_id)
    course = await db.get(Course, certificate.course_id)
    if holder is None or course is None:
        raise not_found("Certificat")
    revoked = certificate.revoked_at is not None
    return CertificateVerificationOut(
        valid=not revoked,
        revoked=revoked,
        holder_name=f"{holder.first_name} {holder.last_name}",
        course_title=course.title,
        issued_at=certificate.issued_at,
    )


# ---------- PDF ----------


def _hours(minutes: int) -> str:
    hours, rest = divmod(minutes, 60)
    if hours == 0:
        return f"{rest} min"
    return f"{hours} h {rest:02d}" if rest else f"{hours} h"


def _french_date(moment: datetime) -> str:
    months = [
        "janvier",
        "février",
        "mars",
        "avril",
        "mai",
        "juin",
        "juillet",
        "août",
        "septembre",
        "octobre",
        "novembre",
        "décembre",
    ]
    return f"{moment.day} {months[moment.month - 1]} {moment.year}"


async def certificate_pdf(db: AsyncSession, certificate_id: uuid.UUID, viewer: User) -> tuple[bytes, str]:
    """PDF A4 paysage, rendu à la demande. Le stockage dans R2 et la génération par le worker
    arriveront avec les médias (jalon J4). Renvoie (contenu, nom de fichier)."""
    from reportlab.lib.colors import Color, HexColor
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.pdfgen import canvas

    detail = await get_certificate(db, certificate_id, viewer)
    buffer = io.BytesIO()
    width, height = landscape(A4)
    pdf = canvas.Canvas(buffer, pagesize=(width, height))
    pdf.setTitle(f"Certificat {detail.code}")
    pdf.setAuthor("LearnHub")
    primary = HexColor("#4f46e5")
    muted = HexColor("#6b7280")
    dark = HexColor("#111827")

    pdf.setStrokeColor(primary)
    pdf.setLineWidth(3)
    pdf.rect(28, 28, width - 56, height - 56)
    pdf.setLineWidth(1)
    pdf.rect(36, 36, width - 72, height - 72)

    def centered(y: float, text: str, font: str, size: int, color: Color = dark) -> None:
        # Un nom ou un titre long rapetisse pour rester dans le cadre.
        while size > 8 and pdf.stringWidth(text, font, size) > width - 140:
            size -= 1
        pdf.setFont(font, size)
        pdf.setFillColor(color)
        pdf.drawCentredString(width / 2, y, text)

    centered(height - 110, "CERTIFICAT DE RÉUSSITE", "Helvetica-Bold", 14, primary)
    centered(height - 170, "LearnHub certifie que", "Helvetica", 14, muted)
    centered(height - 210, f"{detail.holder.first_name} {detail.holder.last_name}", "Helvetica-Bold", 30)
    centered(height - 250, "a suivi avec succès l'intégralité du cours", "Helvetica", 14, muted)
    centered(height - 290, detail.course.title, "Helvetica-Bold", 22)
    instructor = f"{detail.instructor.first_name} {detail.instructor.last_name}"
    centered(
        height - 320,
        f"{_hours(detail.duration_min)} de formation · dispensée par {instructor}",
        "Helvetica",
        12,
        muted,
    )

    pdf.setFont("Helvetica", 11)
    pdf.setFillColor(muted)
    pdf.drawString(90, 120, "Délivré le")
    pdf.drawString(width / 2 + 40, 120, "Numéro de certificat")
    pdf.setFont("Helvetica-Bold", 13)
    pdf.setFillColor(dark)
    pdf.drawString(90, 100, _french_date(detail.issued_at))
    pdf.drawString(width / 2 + 40, 100, detail.code)
    centered(64, f"Vérification : {detail.verify_url}", "Helvetica", 9, muted)
    if detail.revoked:
        centered(height / 2, "CERTIFICAT RÉVOQUÉ", "Helvetica-Bold", 48, HexColor("#dc2626"))
    pdf.showPage()
    pdf.save()
    return buffer.getvalue(), f"certificat-{detail.code}.pdf"
