from sqlalchemy import select

from app import database
from app.models.learning_session import LearningSession, LearningSessionAnswer
from app.services.users import get_or_create_user


def get_discovered_element_ids(auth0_user_id: str) -> list[int]:
    with database.get_session_factory().begin() as session:
        user = get_or_create_user(auth0_user_id, session=session)
        return list(session.scalars(
            select(LearningSessionAnswer.element_id)
            .join(LearningSession, LearningSessionAnswer.session_id == LearningSession.id)
            .where(
                LearningSession.user_id == user.id,
                LearningSessionAnswer.is_correct.is_(True),
            )
            .distinct()
            .order_by(LearningSessionAnswer.element_id)
        ))
