import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { BlocksService } from './blocks.service.js';
import { CreateBlockDto, ListBlocksQuery } from './dto/block.dto.js';

@Controller('properties/:propertyId/blocks')
export class BlocksController {
  constructor(private readonly blocks: BlocksService) {}

  @Get()
  list(@Param('propertyId') propertyId: string, @Query() query: ListBlocksQuery) {
    return this.blocks.list(propertyId, query);
  }

  @Get(':blockId')
  get(@Param('propertyId') propertyId: string, @Param('blockId') blockId: string) {
    return this.blocks.get(propertyId, blockId);
  }

  // A check, not a save, so it answers 200 instead of 201.
  @Post('conflicts')
  @HttpCode(200)
  conflicts(@Param('propertyId') propertyId: string, @Body() input: CreateBlockDto) {
    return this.blocks.findConflicts(propertyId, input);
  }

  @Post()
  create(@Param('propertyId') propertyId: string, @Body() input: CreateBlockDto) {
    return this.blocks.create(propertyId, input);
  }

  @Delete(':blockId')
  @HttpCode(204)
  delete(@Param('propertyId') propertyId: string, @Param('blockId') blockId: string) {
    return this.blocks.delete(propertyId, blockId);
  }
}
