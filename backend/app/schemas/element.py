from pydantic import BaseModel, ConfigDict, Field


class ElementDiscoveriesData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    discovered_element_ids: list[int] = Field(alias="discoveredElementIds")
