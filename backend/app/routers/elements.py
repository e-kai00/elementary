from typing import Annotated

from fastapi import APIRouter, Depends

from app.auth import get_current_user_id
from app.schemas.element import ElementDiscoveriesData
from app.services.elements import get_discovered_element_ids

router = APIRouter()


@router.get("/api/elements/discoveries", response_model=ElementDiscoveriesData)
def element_discoveries(
    user_id: Annotated[str, Depends(get_current_user_id)],
) -> ElementDiscoveriesData:
    return ElementDiscoveriesData(discovered_element_ids=get_discovered_element_ids(user_id))
