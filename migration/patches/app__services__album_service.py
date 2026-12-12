from datetime import datetime
from sqlmodel import Session, select, func
from fastapi import HTTPException

from app.models import Album, Photo
from app.schemas import AlbumCreate, AlbumUpdate, PhotoCreate, PhotoUpdate


def _refresh_album_stats(session: Session, album_id: int) -> None:
    album = session.get(Album, album_id)
    if not album:
        return
    photos = list(
        session.exec(
            select(Photo).where(Photo.album_id == album_id).order_by(Photo.sort, Photo.id)
        ).all()
    )
    album.photo_count = len(photos)
    if not album.cover and photos:
        album.cover = photos[0].url
    if album.cover and not any(p.url == album.cover for p in photos):
        album.cover = photos[0].url if photos else ""
    album.updated_at = datetime.now()
    session.add(album)


def get_albums(session: Session) -> list[Album]:
    return list(session.exec(select(Album).order_by(Album.sort, Album.id)).all())


def get_album_by_id(session: Session, album_id: int) -> Album:
    album = session.get(Album, album_id)
    if not album:
        raise HTTPException(status_code=404, detail="相册不存在")
    return album


def create_album(session: Session, data: AlbumCreate) -> Album:
    title = (data.title or "").strip()
    if not title:
        raise HTTPException(400, "相册名称不能为空")
    if len(title) > 100:
        raise HTTPException(400, "相册名称过长")
    exists = session.exec(select(Album).where(Album.title == title)).first()
    if exists:
        raise HTTPException(409, "已存在同名相册，请直接选择该相册")
    album = Album(
        title=title,
        description=(data.description or "").strip()[:500],
        cover=(data.cover or "").strip()[:500],
        sort=data.sort or 0,
    )
    session.add(album)
    session.commit()
    session.refresh(album)
    return album


def update_album(session: Session, album_id: int, data: AlbumUpdate) -> Album:
    album = session.get(Album, album_id)
    if not album:
        raise HTTPException(status_code=404, detail="相册不存在")
    values = data.model_dump(exclude_unset=True)
    if "title" in values:
        title = (values["title"] or "").strip()
        if not title:
            raise HTTPException(400, "相册名称不能为空")
        if len(title) > 100:
            raise HTTPException(400, "相册名称过长")
        exists = session.exec(
            select(Album).where(Album.title == title).where(Album.id != album_id)
        ).first()
        if exists:
            raise HTTPException(409, "已存在同名相册，请换一个名称")
        album.title = title
    if "description" in values:
        album.description = (values["description"] or "").strip()[:500]
    if "cover" in values:
        album.cover = (values["cover"] or "").strip()[:500]
    if "sort" in values:
        album.sort = values["sort"] or 0
    album.updated_at = datetime.now()
    session.add(album)
    session.commit()
    session.refresh(album)
    return album


def delete_album(session: Session, album_id: int):
    album = session.get(Album, album_id)
    if not album:
        raise HTTPException(status_code=404, detail="相册不存在")
    photos = session.exec(select(Photo).where(Photo.album_id == album_id)).all()
    for photo in photos:
        session.delete(photo)
    session.flush()
    session.delete(album)
    session.commit()


def get_photos(session: Session, album_id: int) -> list[Photo]:
    get_album_by_id(session, album_id)
    return list(
        session.exec(
            select(Photo)
            .where(Photo.album_id == album_id)
            .order_by(Photo.sort, Photo.id)
        ).all()
    )


def add_photo(session: Session, data: PhotoCreate) -> Photo:
    album = session.get(Album, data.album_id)
    if not album:
        raise HTTPException(404, "相册不存在")
    url = (data.url or "").strip()
    if not (url.startswith("/yxl/uploads/") or url.startswith("/yxl/images/") or url.startswith("https://")):
        raise HTTPException(400, "图片地址不合法")
    min_sort = session.exec(
        select(func.min(Photo.sort)).where(Photo.album_id == data.album_id)
    ).one()
    # 新照片放在最前面，上传后无需滚动即可看到；手动排序后统一为 1..n
    next_sort = (min_sort or 1) - 1
    photo = Photo(
        album_id=data.album_id,
        url=url[:500],
        caption=(data.caption or "").strip()[:200],
        orientation=(data.orientation or "landscape")[:20],
        sort=data.sort or next_sort,
    )
    session.add(photo)
    session.flush()
    _refresh_album_stats(session, data.album_id)
    session.commit()
    session.refresh(photo)
    return photo


def update_photo(session: Session, photo_id: int, data: PhotoUpdate) -> Photo:
    photo = session.get(Photo, photo_id)
    if not photo:
        raise HTTPException(404, "照片不存在")
    values = data.model_dump(exclude_unset=True)
    if "caption" in values:
        photo.caption = (values["caption"] or "").strip()[:200]
    if "orientation" in values:
        photo.orientation = (values["orientation"] or "landscape")[:20]
    if "sort" in values:
        photo.sort = values["sort"] or 0
    session.add(photo)
    _refresh_album_stats(session, photo.album_id)
    session.commit()
    session.refresh(photo)
    return photo


def delete_photo(session: Session, photo_id: int):
    photo = session.get(Photo, photo_id)
    if not photo:
        raise HTTPException(status_code=404, detail="照片不存在")
    album_id = photo.album_id
    session.delete(photo)
    session.flush()
    _refresh_album_stats(session, album_id)
    session.commit()
